/**
 * Detect IE browser
 * @const {boolean}
 * @private
 */
const isIE = typeof document !== 'undefined' && document.documentMode

/**
 *
 * @param {string} type
 *
 */
const support = type => window && window[type]

const validAttribute = ['data-iesrc', 'data-alt', 'data-src', 'data-srcset', 'data-background-image', 'data-toggle-class']

const defaultConfig = {
  rootMargin: '0px',
  threshold: 0,
  enableAutoReload: false,
  batchSize: 10, // 批量处理大小
  load(element) {
    if (element.nodeName.toLowerCase() === 'picture') {
      let img = element.querySelector('img')
      let append = false

      if (img === null) {
        img = document.createElement('img')
        append = true
      }

      if (isIE && element.getAttribute('data-iesrc')) {
        img.src = element.getAttribute('data-iesrc')
      }

      if (element.getAttribute('data-alt')) {
        img.alt = element.getAttribute('data-alt')
      }

      if (append) {
        element.append(img)
      }
    }

    if (element.nodeName.toLowerCase() === 'video' && !element.getAttribute('data-src')) {
      if (element.children) {
        const childs = element.children
        let childSrc
        for (let i = 0; i <= childs.length - 1; i++) {
          childSrc = childs[i].getAttribute('data-src')
          if (childSrc) {
            childs[i].src = childSrc
          }
        }

        element.load()
      }
    }

    if (element.getAttribute('data-poster')) {
      element.poster = element.getAttribute('data-poster')
    }

    if (element.getAttribute('data-src')) {
      element.src = element.getAttribute('data-src')
    }

    if (element.getAttribute('data-srcset')) {
      element.setAttribute('srcset', element.getAttribute('data-srcset'))
    }

    let backgroundImageDelimiter = ','
    if (element.getAttribute('data-background-delimiter')) {
      backgroundImageDelimiter = element.getAttribute('data-background-delimiter')
    }

    if (element.getAttribute('data-background-image')) {
      element.style.backgroundImage = `url('${element.getAttribute('data-background-image').split(backgroundImageDelimiter).join('\'),url(\'')}')`
    } else if (element.getAttribute('data-background-image-set')) {
      const imageSetLinks = element.getAttribute('data-background-image-set').split(backgroundImageDelimiter)
      let firstUrlLink = (imageSetLinks[0].substr(0, imageSetLinks[0].indexOf(' ')) || imageSetLinks[0]) // Substring before ... 1x
      firstUrlLink = firstUrlLink.indexOf('url(') === -1 ? `url(${firstUrlLink})` : firstUrlLink
      if (imageSetLinks.length === 1) {
        element.style.backgroundImage = firstUrlLink
      } else {
        element.setAttribute('style', (element.getAttribute('style') || '') + `background-image: ${firstUrlLink}; background-image: -webkit-image-set(${imageSetLinks}); background-image: image-set(${imageSetLinks})`)
      }
    }

    if (element.getAttribute('data-toggle-class')) {
      element.classList.toggle(element.getAttribute('data-toggle-class'))
    }
  },
  loaded() {}
}

function markAsLoaded(element) {
  element.setAttribute('data-loaded', true)
}

function preLoad(element) {
  if (element.getAttribute('data-placeholder-background')) {
    element.style.background = element.getAttribute('data-placeholder-background')
  }
}

const isLoaded = element => element.getAttribute('data-loaded') === 'true'

// 性能监控相关变量
let performanceMonitor = null
let frameCount = 0
let lastTime = performance.now()
let fps = 0

// 性能监控类
class PerformanceMonitor {
  constructor() {
    this.startTime = performance.now()
    this.frames = 0
    this.lastFrameTime = this.startTime
    this.memory = null
    this.animationFrameId = null
    this.callbacks = []
  }

  start() {
    this.animationFrameId = requestAnimationFrame(() => this.update())
  }

  stop() {
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId)
      this.animationFrameId = null
    }
  }

  update() {
    this.frames++
    const now = performance.now()
    const deltaTime = now - this.lastFrameTime
    
    // 计算FPS（每秒更新一次）
    if (now - this.startTime >= 1000) {
      fps = Math.round((this.frames * 1000) / (now - this.startTime))
      this.startTime = now
      this.frames = 0
      
      // 获取内存使用情况（如果支持）
      if (window.performance && window.performance.memory) {
        this.memory = {
          usedJSHeapSize: this.formatBytes(window.performance.memory.usedJSHeapSize),
          totalJSHeapSize: this.formatBytes(window.performance.memory.totalJSHeapSize),
          jsHeapSizeLimit: this.formatBytes(window.performance.memory.jsHeapSizeLimit)
        }
      }
      
      // 通知回调
      this.callbacks.forEach(callback => callback({ fps, memory: this.memory }))
    }
    
    this.lastFrameTime = now
    this.animationFrameId = requestAnimationFrame(() => this.update())
  }

  formatBytes(bytes, decimals = 2) {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const dm = decimals < 0 ? 0 : decimals
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i]
  }

  onUpdate(callback) {
    this.callbacks.push(callback)
  }

  getFPS() {
    return fps
  }

  getMemory() {
    return this.memory
  }
}

// 批量处理函数
function processBatch(elements, startIndex, batchSize, processFn) {
  const endIndex = Math.min(startIndex + batchSize, elements.length)
  for (let i = startIndex; i < endIndex; i++) {
    processFn(elements[i])
  }
  return endIndex
}

// 使用requestAnimationFrame的节流函数
function rafThrottle(fn) {
  let ticking = false
  return function(...args) {
    if (!ticking) {
      requestAnimationFrame(() => {
        fn.apply(this, args)
        ticking = false
      })
      ticking = true
    }
  }
}

const onIntersection = (load, loaded, observer, mutationObserver, enableAutoReload) => (entries) => {
  // 使用requestAnimationFrame进行批量处理
  requestAnimationFrame(() => {
    entries.forEach(entry => {
      if (entry.intersectionRatio > 0 || entry.isIntersecting) {
        observer.unobserve(entry.target)

        // 自动清理已加载元素的事件监听器
        if (mutationObserver && enableAutoReload) {
          try {
            mutationObserver.disconnect(entry.target)
          } catch (e) {
            // 忽略错误
          }
        }

        if (!isLoaded(entry.target)) {
          load(entry.target)
          markAsLoaded(entry.target)
          loaded(entry.target)
        }
      }
    })
  })
}

const onMutation = load => entries => {
  // 使用requestAnimationFrame进行批量处理
  requestAnimationFrame(() => {
    entries.forEach(entry => {
      if (isLoaded(entry.target) && entry.type === 'attributes' && validAttribute.indexOf(entry.attributeName) > -1) {
        load(entry.target)
      }
    })
  })
}

const getElements = (selector, root = document) => {
  if (selector instanceof Element) {
    return [selector]
  }

  if (selector instanceof NodeList) {
    return selector
  }

  return root.querySelectorAll(selector)
}

export default function (selector = '.lozad', options = {}) {
  const {root, rootMargin, threshold, enableAutoReload, load, loaded, batchSize} = Object.assign({}, defaultConfig, options)
  let observer
  let mutationObserver
  let isObserving = false
  let batchProcessingId = null
  
  // 初始化性能监控
  if (options.enablePerformanceMonitor) {
    performanceMonitor = new PerformanceMonitor()
    performanceMonitor.start()
  }

  if (support('IntersectionObserver')) {
    observer = new IntersectionObserver(onIntersection(load, loaded, observer, mutationObserver, enableAutoReload), {
      root,
      rootMargin,
      threshold
    })
  }

  if (support('MutationObserver') && enableAutoReload) {
    mutationObserver = new MutationObserver(onMutation(load, loaded))
  }

  const elements = getElements(selector, root)
  for (let i = 0; i < elements.length; i++) {
    preLoad(elements[i])
  }

  // 批量观察元素的函数
  const batchObserve = rafThrottle(() => {
    const elements = getElements(selector, root)
    let currentIndex = 0
    
    const processNextBatch = () => {
      currentIndex = processBatch(elements, currentIndex, batchSize, element => {
        if (isLoaded(element)) {
          return
        }

        if (observer) {
          if (mutationObserver && enableAutoReload) {
            mutationObserver.observe(element, {subtree: true, attributes: true, attributeFilter: validAttribute})
          }

          observer.observe(element)
        } else {
          load(element)
          markAsLoaded(element)
          loaded(element)
        }
      })
      
      if (currentIndex < elements.length) {
        batchProcessingId = requestAnimationFrame(processNextBatch)
      } else {
        batchProcessingId = null
      }
    }
    
    processNextBatch()
  })

  return {
    observe() {
      if (isObserving) {
        return
      }
      isObserving = true
      batchObserve()
    },
    
    triggerLoad(element) {
      if (isLoaded(element)) {
        return
      }

      load(element)
      markAsLoaded(element)
      loaded(element)
    },
    
    // 停止观察并清理资源
    destroy() {
      isObserving = false
      
      if (observer) {
        observer.disconnect()
      }
      
      if (mutationObserver) {
        mutationObserver.disconnect()
      }
      
      if (batchProcessingId) {
        cancelAnimationFrame(batchProcessingId)
        batchProcessingId = null
      }
      
      if (performanceMonitor) {
        performanceMonitor.stop()
        performanceMonitor = null
      }
    },
    
    // 性能监控接口
    getPerformanceMonitor() {
      return performanceMonitor
    },
    
    // 获取当前FPS
    getFPS() {
      return performanceMonitor ? performanceMonitor.getFPS() : 0
    },
    
    // 获取内存使用情况
    getMemoryUsage() {
      return performanceMonitor ? performanceMonitor.getMemory() : null
    },
    
    observer,
    mutationObserver
  }
}
