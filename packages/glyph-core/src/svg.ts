/**
 * SVG 文本预处理（纯 TS、零 DOM）：消毒 + 规整尺寸/viewBox，使其能稳定通过 Blob + Image 渲染到离屏 Canvas。
 * 注意：这里不做 DOM 注入，浏览器端渲染始终走 `<img src=blob:...>`，不把 SVG 写入主页面 innerHTML。
 */

export interface PreparedSvg {
  /** 消毒并补齐尺寸属性后的 SVG 文本。 */
  svg: string;
  /** 逻辑宽高（用户坐标）。 */
  width: number;
  height: number;
}

export class SvgError extends Error {}

const DEFAULT_SIZE = 24; // 无 viewBox 且无 width/height 时按常见的 24×24 图标坐标系处理
const MAX_DIM = 4096;

function parseLen(v: string | null): number | null {
  if (!v) return null;
  const m = v.trim().match(/^([0-9]*\.?[0-9]+)\s*(px)?$/i);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function getAttr(tag: string, name: string): string | null {
  const re = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i');
  const m = tag.match(re);
  if (!m) return null;
  return m[2] ?? m[3] ?? '';
}

function setAttr(tag: string, name: string, value: string): string {
  const re = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i');
  if (re.test(tag)) return tag.replace(re, ` ${name}="${value}"`);
  return tag.replace(/\s*(\/?)>$/, ` ${name}="${value}"$1>`);
}

/** 移除危险内容：脚本、foreignObject、iframe、内嵌外链图像、事件属性、javascript: 协议。 */
export function sanitizeSvg(svg: string): string {
  let s = svg;
  s = s.replace(/<\?xml[\s\S]*?\?>/gi, '');
  s = s.replace(/<!DOCTYPE[\s\S]*?>/gi, '');
  s = s.replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '');
  s = s.replace(/<script\b[^>]*\/>/gi, '');
  s = s.replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject\s*>/gi, '');
  s = s.replace(/<iframe\b[^>]*>[\s\S]*?(<\/iframe\s*>|\/>)/gi, '');
  s = s.replace(/<image\b[^>]*\/?>(?:[\s\S]*?<\/image\s*>)?/gi, '');
  s = s.replace(/<use\b[^>]*\b(?:xlink:)?href\s*=\s*["']\s*(?!#)[^"']*["'][^>]*>/gi, '');
  // on* 事件属性
  s = s.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  // javascript:/data:text/html 协议
  s = s.replace(/\b(?:xlink:)?href\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html)[^"']*\1/gi, '');
  s = s.replace(/javascript\s*:/gi, '');
  s = s.replace(/url\s*\(\s*["']?\s*javascript:[^)]*\)/gi, 'none');
  return s;
}

/** 消毒并规整 SVG 的 width/height/viewBox。 */
export function prepareSvg(input: string): PreparedSvg {
  if (typeof input !== 'string' || !input.trim()) throw new SvgError('SVG 内容为空');
  const sanitized = sanitizeSvg(input.trim());
  const m = sanitized.match(/<svg\b[^>]*>/i);
  if (!m) throw new SvgError('未找到 <svg> 根元素');
  let tag = m[0];

  let w = parseLen(getAttr(tag, 'width'));
  let h = parseLen(getAttr(tag, 'height'));
  const vbRaw = getAttr(tag, 'viewBox');
  let vb: [number, number, number, number] | null = null;
  if (vbRaw) {
    const nums = vbRaw.trim().split(/[\s,]+/).map(Number);
    if (nums.length === 4 && nums.every((n) => Number.isFinite(n)) && nums[2] > 0 && nums[3] > 0) {
      vb = [nums[0], nums[1], nums[2], nums[3]];
    }
  }

  if (w !== null && h !== null) {
    if (!vb) {
      tag = setAttr(tag, 'viewBox', `0 0 ${w} ${h}`);
      vb = [0, 0, w, h];
    }
  } else if (vb) {
    w = vb[2];
    h = vb[3];
    tag = setAttr(tag, 'width', String(w));
    tag = setAttr(tag, 'height', String(h));
  } else {
    w = DEFAULT_SIZE;
    h = DEFAULT_SIZE;
    tag = setAttr(tag, 'width', String(w));
    tag = setAttr(tag, 'height', String(h));
    tag = setAttr(tag, 'viewBox', `0 0 ${w} ${h}`);
  }

  // 尺寸上限保护，避免超大画布渲染
  if (w! > MAX_DIM || h! > MAX_DIM) {
    const k = MAX_DIM / Math.max(w!, h!);
    w = Math.max(1, Math.round(w! * k));
    h = Math.max(1, Math.round(h! * k));
    tag = setAttr(tag, 'width', String(w));
    tag = setAttr(tag, 'height', String(h));
    if (vb) {
      // 等比缩放 viewBox 尺寸，不改变内容坐标范围（仅用于渲染加速）
      const nv = [vb[0], vb[1], vb[2], vb[3]];
      tag = setAttr(tag, 'viewBox', nv.join(' '));
    }
  }

  // 确保根标签带 xmlns（Blob 内 <img> 加载需要）
  if (!/\sxmlns\s*=/i.test(tag)) tag = setAttr(tag, 'xmlns', 'http://www.w3.org/2000/svg');

  const out = sanitized.slice(0, m.index!) + tag + sanitized.slice(m.index! + m[0].length);
  return { svg: out, width: w!, height: h! };
}
