import { ref, computed, nextTick } from 'vue';

/**
 * 可复用的面板拖动组合式函数
 * @param {Object} options
 * @param {Ref<HTMLElement>} options.elRef - 要拖动的元素 ref
 * @param {number} options.defaultX - 默认 X 坐标
 * @param {number} options.defaultY - 默认 Y 坐标
 * @param {Function} options.getDefaultPosition - 计算默认位置的函数，优先级高于 defaultX/defaultY
 * @param {boolean} options.initFromRect - 是否在初始化时从当前 DOM 位置读取坐标
 * @param {number} options.boundaryMargin - 边界留白（默认 12）
 */
export function useDraggable(options = {}) {
  const {
    elRef = null,
    defaultX = 0,
    defaultY = 0,
    getDefaultPosition = null,
    initFromRect = false,
    boundaryMargin = 12,
  } = options;

  const x = ref(defaultX);
  const y = ref(defaultY);
  const isDragging = ref(false);

  let startX = 0;
  let startY = 0;
  let initialX = 0;
  let initialY = 0;

  async function initialize() {
    if (!elRef?.value) {
      if (typeof getDefaultPosition === 'function') {
        const pos = getDefaultPosition();
        x.value = pos.x ?? defaultX;
        y.value = pos.y ?? defaultY;
      }
      return;
    }

    await nextTick();

    if (initFromRect) {
      const el = elRef.value;
      const parent = el.offsetParent || el.parentElement;
      if (parent) {
        const elRect = el.getBoundingClientRect();
        const parentRect = parent.getBoundingClientRect();
        x.value = elRect.left - parentRect.left;
        y.value = elRect.top - parentRect.top;
      }
    } else if (typeof getDefaultPosition === 'function') {
      const pos = getDefaultPosition();
      x.value = pos.x ?? defaultX;
      y.value = pos.y ?? defaultY;
    }
  }

  function startDrag(event) {
    // 忽略右键点击
    if (event.button !== 0) return;

    // 如果点击的是交互元素或其子元素，不触发拖动
    const interactiveSelector = 'button, input, textarea, select, a, [contenteditable], label, .toggle-label';
    if (event.target.closest(interactiveSelector)) return;

    isDragging.value = true;
    startX = event.clientX;
    startY = event.clientY;
    initialX = x.value;
    initialY = y.value;

    document.addEventListener('mousemove', onDragMove, { passive: true });
    document.addEventListener('mouseup', onDragEnd);

    event.preventDefault();
    event.stopPropagation();
  }

  function onDragMove(event) {
    if (!isDragging.value) return;

    let nextX = initialX + (event.clientX - startX);
    let nextY = initialY + (event.clientY - startY);

    // 简单的视口边界限制
    const el = elRef?.value;
    if (el) {
      const parent = el.offsetParent || document.documentElement;
      const parentRect = parent.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const elWidth = elRect.width || el.offsetWidth || 200;
      const elHeight = elRect.height || el.offsetHeight || 100;

      nextX = Math.max(boundaryMargin, Math.min(nextX, parentRect.width - elWidth - boundaryMargin));
      nextY = Math.max(boundaryMargin, Math.min(nextY, parentRect.height - elHeight - boundaryMargin));
    }

    x.value = nextX;
    y.value = nextY;
  }

  function onDragEnd() {
    isDragging.value = false;
    document.removeEventListener('mousemove', onDragMove);
    document.removeEventListener('mouseup', onDragEnd);
  }

  const style = computed(() => ({
    left: `${x.value}px`,
    top: `${y.value}px`,
    right: 'auto',
    bottom: 'auto',
    transform: 'none',
  }));

  return {
    x,
    y,
    isDragging,
    style,
    startDrag,
    initialize,
  };
}
