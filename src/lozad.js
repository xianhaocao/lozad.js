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

const onIntersection = (load, loaded) => (entries, observer) => {
  entries.forEach(entry => {
    if (entry.intersectionRatio > 0 || entry.isIntersecting) {
      observer.unobserve(entry.target)

      if (!isLoaded(entry.target)) {
        load(entry.target)
        markAsLoaded(entry.target)
        loaded(entry.target)
      }
    }
  })
}

const onMutation = load => entries => {
  entries.forEach(entry => {
    if (isLoaded(entry.target) && entry.type === 'attributes' && validAttribute.indexOf(entry.attributeName) > -1) {
      load(entry.target)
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

// 检测网络类型
const getNetworkType = () => {
  if (!navigator || !navigator.connection) return 'fast'
  const effectiveType = navigator.connection.effectiveType || '4g'
  return ['slow-2g', '2g'].includes(effectiveType) ? 'slow' : 'fast'
}

// 检测设备类型
const getDeviceType = () => {
  const width = window.innerWidth
  if (width < 768) return 'mobile'
  if (width < 1024) return 'tablet'
  return 'desktop'
}

export default function (selector = '.lozad', options = {}) {
  const {root, rootMargin, threshold, enableAutoReload, load, loaded, deviceThresholds, networkThresholds, resourceTypeThresholds} = Object.assign({}, defaultConfig, {
    deviceThresholds: { mobile: 0.1, tablet: 0.2, desktop: 0.25 },
    networkThresholds: { slow: 0.0, fast: 0.3 },
    resourceTypeThresholds: {}
  }, options)
  
  // 确定默认阈值
  let defaultThreshold = threshold
  
  // 应用设备预设
  const deviceType = getDeviceType()
  if (deviceThresholds[deviceType] !== undefined) {
    defaultThreshold = deviceThresholds[deviceType]
  }
  
  // 应用网络类型调整
  const networkType = getNetworkType()
  if (networkThresholds[networkType] !== undefined) {
    defaultThreshold = networkThresholds[networkType]
  }

  let observer
  let mutationObserver
  
  // 为不同阈值创建不同的观察者
  const observers = new Map()
  
  const createObserver = (obsThreshold) => {
    if (!observers.has(obsThreshold)) {
      const newObserver = new IntersectionObserver(onIntersection(load, loaded), {
        root,
        rootMargin,
        threshold: obsThreshold
      })
      observers.set(obsThreshold, newObserver)
    }
    return observers.get(obsThreshold)
  }
  
  if (support('IntersectionObserver')) {
    observer = createObserver(defaultThreshold)
  }

  if (support('MutationObserver') && enableAutoReload) {
    mutationObserver = new MutationObserver(onMutation(load, loaded))
  }

  const elements = getElements(selector, root)
  for (let i = 0; i < elements.length; i++) {
    preLoad(elements[i])
  }

  return {
    observe() {
      const elements = getElements(selector, root)

      for (let i = 0; i < elements.length; i++) {
        if (isLoaded(elements[i])) {
          continue
        }

        // 确定元素的具体阈值
        let elementThreshold = defaultThreshold
        
        // 检查元素属性中的阈值
        if (elements[i].getAttribute('data-threshold')) {
          elementThreshold = parseFloat(elements[i].getAttribute('data-threshold'))
        }
        
        // 检查资源类型阈值
        const resourceType = elements[i].getAttribute('data-resource-type')
        if (resourceType && resourceTypeThresholds[resourceType]) {
          elementThreshold = resourceTypeThresholds[resourceType]
        }

        if (support('IntersectionObserver')) {
          const currentObserver = createObserver(elementThreshold)
          
          if (mutationObserver && enableAutoReload) {
            mutationObserver.observe(elements[i], {subtree: true, attributes: true, attributeFilter: validAttribute})
          }

          currentObserver.observe(elements[i])
          continue
        }

        load(elements[i])
        markAsLoaded(elements[i])
        loaded(elements[i])
      }
    },
    triggerLoad(element) {
      if (isLoaded(element)) {
        return
      }

      load(element)
      markAsLoaded(element)
      loaded(element)
    },
    observer,
    observers,
    mutationObserver,
    getNetworkType,
    getDeviceType
  }
}
