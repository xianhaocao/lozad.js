/**
 * Detect IE browser
 * @const {boolean}
 * @private
 */
const isIE = typeof document !== 'undefined' && document.documentMode

/**
 * Check if browser supports a specific feature
 * @param {string} type - Feature to check
 * @returns {boolean}
 */
const support = type => window && window[type]

const validAttribute = ['data-iesrc', 'data-alt', 'data-src', 'data-srcset', 'data-background-image', 'data-toggle-class']

// Performance monitoring data
let performanceData = {
  fps: 0,
  memory: 0,
  lastFrameTime: performance.now(),
  frameCount: 0,
  fpsStartTime: performance.now()
}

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

// Performance monitoring function
function updatePerformanceMetrics() {
  const now = performance.now()
  performanceData.frameCount++
  
  // Calculate FPS every second
  if (now - performanceData.fpsStartTime >= 1000) {
    performanceData.fps = Math.round((performanceData.frameCount * 1000) / (now - performanceData.fpsStartTime))
    performanceData.frameCount = 0
    performanceData.fpsStartTime = now
  }
  
  // Calculate memory usage (if supported)
  if (support('performance') && performance.memory) {
    performanceData.memory = Math.round(performance.memory.usedJSHeapSize / 1048576) // Convert to MB
  }
}

// Batch processing with requestAnimationFrame
function createBatchProcessor(processor, batchSize = 10) {
  let queue = []
  let isProcessing = false
  let rafId = null

  const processBatch = () => {
    if (queue.length === 0) {
      isProcessing = false
      return
    }

    // Process batch
    const batch = queue.splice(0, batchSize)
    batch.forEach(processor)
    
    // Continue processing next batch
    rafId = requestAnimationFrame(() => {
      updatePerformanceMetrics()
      processBatch()
    })
  }

  return {
    add(item) {
      queue.push(item)
      if (!isProcessing) {
        isProcessing = true
        rafId = requestAnimationFrame(() => {
          updatePerformanceMetrics()
          processBatch()
        })
      }
    },
    clear() {
      queue = []
      if (rafId) {
        cancelAnimationFrame(rafId)
        rafId = null
      }
      isProcessing = false
    },
    getQueueSize() {
      return queue.length
    }
  }
}

const onIntersection = (load, loaded, batchProcessor) => (entries, observer) => {
  entries.forEach(entry => {
    if (entry.intersectionRatio > 0 || entry.isIntersecting) {
      observer.unobserve(entry.target)

      if (!isLoaded(entry.target)) {
        batchProcessor.add(() => {
          load(entry.target)
          markAsLoaded(entry.target)
          loaded(entry.target)
        })
      }
    }
  })
}

const onMutation = (load, batchProcessor) => entries => {
  entries.forEach(entry => {
    if (isLoaded(entry.target) && entry.type === 'attributes' && validAttribute.indexOf(entry.attributeName) > -1) {
      batchProcessor.add(() => load(entry.target))
    }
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
  const config = Object.assign({}, defaultConfig, options)
  const {root, rootMargin, threshold, enableAutoReload, load, loaded, batchSize} = config
  
  let observer
  let mutationObserver
  let batchProcessor = createBatchProcessor(fn => fn(), batchSize)
  let loadedElements = new Set()
  
  if (support('IntersectionObserver')) {
    observer = new IntersectionObserver(onIntersection(load, loaded, batchProcessor), {
      root,
      rootMargin,
      threshold
    })
  }

  if (support('MutationObserver') && enableAutoReload) {
    mutationObserver = new MutationObserver(onMutation(load, batchProcessor))
  }

  const elements = getElements(selector, root)
  for (let i = 0; i < elements.length; i++) {
    preLoad(elements[i])
  }

  return {
    observe() {
      const elements = getElements(selector, root)

      for (let i = 0; i < elements.length; i++) {
        const element = elements[i]
        
        if (isLoaded(element)) {
          continue
        }

        if (observer) {
          if (mutationObserver && enableAutoReload) {
            mutationObserver.observe(element, {subtree: true, attributes: true, attributeFilter: validAttribute})
          }

          observer.observe(element)
          continue
        }

        batchProcessor.add(() => {
          load(element)
          markAsLoaded(element)
          loaded(element)
        })
      }
    },
    triggerLoad(element) {
      if (isLoaded(element)) {
        return
      }

      batchProcessor.add(() => {
        load(element)
        markAsLoaded(element)
        loaded(element)
      })
    },
    // 自动清理已加载元素的事件监听器
    cleanupLoadedElements() {
      const elements = getElements(selector, root)
      
      elements.forEach(element => {
        if (isLoaded(element) && !loadedElements.has(element)) {
          if (mutationObserver) {
            try {
              mutationObserver.unobserve(element)
            } catch (e) {
              // Element might already be unobserved
            }
          }
          if (observer) {
            try {
              observer.unobserve(element)
            } catch (e) {
              // Element might already be unobserved
            }
          }
          loadedElements.add(element)
        }
      })
    },
    // 性能监控接口
    getPerformanceMetrics() {
      return {
        fps: performanceData.fps,
        memory: performanceData.memory,
        batchQueueSize: batchProcessor.getQueueSize(),
        loadedElementsCount: loadedElements.size
      }
    },
    // 开始性能监控
    startPerformanceMonitoring() {
      const monitor = () => {
        updatePerformanceMetrics()
        this.performanceMonitorId = requestAnimationFrame(monitor)
      }
      this.performanceMonitorId = requestAnimationFrame(monitor)
    },
    // 停止性能监控
    stopPerformanceMonitoring() {
      if (this.performanceMonitorId) {
        cancelAnimationFrame(this.performanceMonitorId)
        this.performanceMonitorId = null
      }
    },
    // 清理所有资源
    destroy() {
      this.stopPerformanceMonitoring()
      batchProcessor.clear()
      
      if (observer) {
        observer.disconnect()
      }
      
      if (mutationObserver) {
        mutationObserver.disconnect()
      }
      
      loadedElements.clear()
    },
    observer,
    mutationObserver,
    batchProcessor
  }
}
