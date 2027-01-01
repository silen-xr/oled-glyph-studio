import { describe, it, expect } from 'vitest';
import { prepareSvg, sanitizeSvg, SvgError } from '../src';

describe('prepareSvg', () => {
  it('无 viewBox 仅 width/height：自动补 viewBox', () => {
    const r = prepareSvg('<svg width="32" height="24"><rect width="32" height="24"/></svg>');
    expect(r.width).toBe(32);
    expect(r.height).toBe(24);
    expect(r.svg).toMatch(/viewBox="0 0 32 24"/);
    expect(r.svg).toMatch(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  });

  it('仅有 viewBox：补 width/height', () => {
    const r = prepareSvg('<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>');
    expect(r.width).toBe(24);
    expect(r.height).toBe(24);
    expect(r.svg).toMatch(/width="24"/);
    expect(r.svg).toMatch(/height="24"/);
  });

  it('无任何尺寸信息：默认 24×24 坐标系', () => {
    const r = prepareSvg('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h24v24H0z"/></svg>');
    expect(r.width).toBe(24);
    expect(r.height).toBe(24);
    expect(r.svg).toMatch(/viewBox="0 0 24 24"/);
  });

  it('宽高为百分比/非法值时回落到 viewBox', () => {
    const r = prepareSvg('<svg width="100%" height="100%" viewBox="0 0 48 32"></svg>');
    expect(r.width).toBe(48);
    expect(r.height).toBe(32);
    expect(r.svg).toMatch(/width="48"/);
  });

  it('带 px 单位的宽高可解析', () => {
    const r = prepareSvg('<svg width="16px" height="16px"></svg>');
    expect(r.width).toBe(16);
    expect(r.height).toBe(16);
  });

  it('移除 <script> / on* 事件 / javascript: 协议', () => {
    const dirty = `<svg width="16" height="16" onload="alert(1)">
      <script>alert('x')</script>
      <a href="javascript:alert(1)"><rect width="16" height="16" onclick="evil()"/></a>
      <foreignObject><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject>
      <path d="M0 0L16 16"/>
    </svg>`;
    const r = prepareSvg(dirty);
    expect(r.svg).not.toMatch(/<script/i);
    expect(r.svg).not.toMatch(/onload/i);
    expect(r.svg).not.toMatch(/onclick/i);
    expect(r.svg).not.toMatch(/javascript:/i);
    expect(r.svg).not.toMatch(/foreignObject/i);
    expect(r.svg).toContain('M0 0L16 16');
  });

  it('小写/混合标签也能识别并消毒', () => {
    const r = prepareSvg('<SVG WIDTH="8" HEIGHT="8"><SCRIPT>x</SCRIPT><rect width="8" height="8"/></SVG>');
    expect(r.svg).not.toMatch(/script/i);
    expect(r.width).toBe(8);
  });

  it('保留合法内容与注释外的元素', () => {
    const src = '<?xml version="1.0"?><!-- c --><svg width="24" height="24" fill="none" stroke="#000"><path d="M4 4h16v16H4z"/></svg>';
    const r = prepareSvg(src);
    expect(r.svg).toContain('fill="none"');
    expect(r.svg).toContain('stroke="#000"');
    expect(r.svg).not.toContain('<?xml');
    expect(r.svg).not.toContain('<!--');
  });

  it('移除 <image> 与 <use> 外链', () => {
    const s = sanitizeSvg('<svg><image href="http://evil/x.png" width="10" height="10"/><use href="http://evil/s.svg#a"/><rect width="4" height="4"/></svg>');
    expect(s).not.toMatch(/<image/i);
    expect(s).not.toMatch(/http:\/\/evil/);
    expect(s).toContain('<rect');
  });

  it('非法输入抛 SvgError', () => {
    expect(() => prepareSvg('')).toThrow(SvgError);
    expect(() => prepareSvg('not an svg')).toThrow(SvgError);
    expect(() => prepareSvg('<div>hello</div>')).toThrow(SvgError);
  });

  it('超大尺寸被限制', () => {
    const r = prepareSvg('<svg width="20000" height="10000"><rect width="10" height="10"/></svg>');
    expect(Math.max(r.width, r.height)).toBeLessThanOrEqual(4096);
  });

  it('颜色不写死的普通 path 原样保留', () => {
    const r = prepareSvg('<svg width="12" height="12"><path d="M6 1L11 11H1Z" fill="#111"/></svg>');
    expect(r.svg).toContain('fill="#111"');
  });
});
