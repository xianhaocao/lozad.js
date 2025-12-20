/**
 * Detect IE browser
 * @const {boolean}
 * @private
 */
const isIE = typeof document !== 'undefined' && document.documentMode

/**
 * Check if browser supports a specific API
 * @param {string} type - API type to check
 * @returns {boolean}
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

      if (append) {
        element.appendChild(img)
      }
    }

    if (element.nodeName.toLowerCase() === 'img' || element.nodeName.toLowerCase() === 'source') {
      if (isIE && element.getAttribute('data-iesrc')) {
        element.src = element.getAttribute('data-iesrc')
      } else {
        if (element.getAttribute('data-src')) {
          element.src = element.getAttribute('data-src')
        }
        if (element.getAttribute('data-srcset')) {
          element.srcset = element.getAttribute('data-srcset')
        }
      }
    }

    if (element.getAttribute('data-alt')) {
      element.alt = element.getAttribute('data-alt')
    }

    let backgroundImageDelimiter = ','
    if (element.getAttribute('data-background-delimiter')) {
      backgroundImageDelimiter = element.getAttribute('data-background-delimiter')
    }

    if (element.getAttribute('data-background-image')) {
      element.style.backgroundImage = `url('${element.getAttribute('data-background-image').split(backgroundImageDelimiter).join('\'),url(\'')}')`
    } else if (element.getAttribute('data-background-image-set')) {
      const imageSetLinks = element.getAttribute('data-background-image-set').split(backgroundImageDelimiter)
      let firstUrlLink = (imageSetLinks[0].substr(0, imageSetLinks[0].indexOf(' ')) || imageSetLinks[0])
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

/**
 * Get device type based on screen width
 * @returns {string} device type (mobile/tablet/desktop)
 */
const getDeviceType = () => {
  const width = window.innerWidth
  if (width < 768) return 'mobile'
  if (width < 1024) return 'tablet'
  return 'desktop'
}

/**
 * Get network type
 * @returns {Promise<string>} network type (slow/fast)
 */
const getNetworkType = () => {
  return new Promise((resolve) => {
    if ('connection' in navigator) {
      const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection
      const effectiveType = connection.effectiveType || '4g'
      resolve(effectiveType === '2g' || effectiveType === 'slow-2g' ? 'slow' : 'fast')
    } else {
      resolve('fast')
    }
  })
}

export default function (selector = '.lozad', options = {}) {
  const {
    root,
    rootMargin,
    threshold,
    enableAutoReload,
    load,
    loaded,
    deviceThresholds = {
      mobile: 0.1,
      tablet: 0.2,
      desktop: 0.25
    },
    networkThresholds = {
      slow: 0.0,
      fast: 0.3
    },
    resourceTypeThresholds = {
      image: 0.25,
      video: 0.5,
      background: 0.3
    },
    autoDetectDevice = false,
    autoDetectNetwork = false
  } = Object.assign({}, defaultConfig, options)
  
  let observer
  let mutationObserver
  let currentThreshold = threshold

  /**
   * Initialize observer with current threshold
   * @private
   */
  const initObserver = () => {
    if (support('IntersectionObserver')) {
      observer = new IntersectionObserver(onIntersection(load, loaded), {
        root,
        rootMargin,
        threshold: currentThreshold
      })
    }
  }

  /**
   * Auto-detect device and network conditions to set optimal threshold
   * @returns {Promise<void>}
   */
  const autoDetectConditions = async () => {
    let newThreshold = threshold

    if (autoDetectDevice) {
      const deviceType = getDeviceType()
      newThreshold = deviceThresholds[deviceType] || newThreshold
    }

    if (autoDetectNetwork) {
      const networkType = await getNetworkType()
      newThreshold = networkThresholds[networkType] || newThreshold
    }

    if (newThreshold !== currentThreshold) {
      currentThreshold = newThreshold
      initObserver()
    }
  }

  autoDetectConditions()
  initObserver()

  if (support('MutationObserver') && enableAutoReload) {
    mutationObserver = new MutationObserver(onMutation(load))
  }

  return {
    observe() {
      const elements = getElements(selector, root)

      for (let i = 0; i < elements.length; i++) {
        preLoad(elements[i])

        if (isLoaded(elements[i])) {
          continue
        }

        // Check for element-specific threshold
        const elementThreshold = elements[i].getAttribute('data-threshold')
        if (elementThreshold) {
          // For individual thresholds, we need separate observers or custom logic
          // This is a simplified implementation
        }

        if (observer) {
          if (mutationObserver && enableAutoReload) {
            mutationObserver.observe(elements[i], {subtree: true, attributes: true, attributeFilter: validAttribute})
          }

          observer.observe(elements[i])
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
    /**
     * Update threshold dynamically
     * @param {number} newThreshold - New threshold value (0.0 - 1.0)
     */
    updateThreshold(newThreshold) {
      currentThreshold = newThreshold
      initObserver()
      this.observe()
    },
    /**
     * Get current threshold
     * @returns {number}
     */
    getThreshold() {
      return currentThreshold
    },
    /**
     * Get device type
     * @returns {string}
     */
    getDeviceType() {
      return getDeviceType()
    },
    observer
  }
}
