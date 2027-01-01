import { describe, it, expect } from 'vitest';
import {
  stripAndCollect,
  stripAndCollectPy,
  scanSourceText,
  extractFromText,
  diffCharset,
  detectLang,
  charPassesFilter,
} from '../src';

describe('detectLang', () => {
  it('按扩展名识别', () => {
    expect(detectLang('main.c')).toBe('c');
    expect(detectLang('app.h')).toBe('c');
    expect(detectLang('Main.cpp')).toBe('c');
    expect(detectLang('sketch.ino')).toBe('c');
    expect(detectLang('index.ts')).toBe('js');
    expect(detectLang('tool.py')).toBe('python');
    expect(detectLang('notes.txt')).toBe('plain');
  });
  it('未知扩展名按内容猜测', () => {
    expect(detectLang('x.unknown', '#include <stdio.h>\nconst char* s = "A";')).toBe('c');
    expect(detectLang('x.unknown', 'def foo():\n    return 1')).toBe('python');
    expect(detectLang('x.unknown', 'const a = 1;')).toBe('js');
  });
});

describe('stripAndCollect（C/JS 注释剥离）', () => {
  it('字符串内的 // 不会被当成注释', () => {
    const r = stripAndCollect('const char* u = "http://a.b"; // 注释里的汉字', false);
    expect(r.literals).toEqual(['http://a.b']);
    expect(r.cleaned).not.toContain('注释里的汉字');
    expect(r.cleaned).toContain('http://a.b');
  });

  it('字符串内的 /* */ 不会被当成注释', () => {
    const r = stripAndCollect('const char* s = "/* not comment */"; /* 块注释 汉字 */', false);
    expect(r.literals).toEqual(['/* not comment */']);
    expect(r.cleaned).not.toContain('块注释');
    expect(r.cleaned).not.toContain('汉字');
  });

  it('转义引号 \\" 正确解析', () => {
    const r = stripAndCollect('const char* s = "他说\\"你好\\""; // 尾注释', false);
    expect(r.literals).toEqual(['他说"你好"']);
    // 转义引号后面的 // 不应提前截断字符串
    const r2 = stripAndCollect('const char* s = "a\\"//b"; // real comment 汉字', false);
    expect(r2.literals).toEqual(['a"//b']);
    expect(r2.cleaned).not.toContain('real comment');
  });

  it('C 模式字符字面量 \'"\' 不造成引号错位', () => {
    const r = stripAndCollect('char q = \'"\'; const char* s = "ABC"; // 注释汉字', false);
    expect(r.literals).toEqual(['ABC']);
    expect(r.cleaned).not.toContain('注释汉字');
  });

  it('C 模式跳过字符字面量、不把 \'a\' 当文本', () => {
    const r = stripAndCollect("char c = '中'; const char* s = \"好\";", false);
    expect(r.literals).toEqual(['好']);
  });

  it('JS 模式单引号与模板字符串也收集，且处理 \\\' 转义', () => {
    const r = stripAndCollect("const a = 'it\\'s 你好'; const b = `温度 ${x} 度`; // 注释", true);
    expect(r.literals).toEqual(["it's 你好", '温度 ${x} 度']);
    expect(r.cleaned).not.toContain('注释');
  });

  it('转义反斜杠 \\\\ 结尾不影响字符串闭合', () => {
    const r = stripAndCollect('const s = "C:\\\\path\\\\"; const t = "后"; // 注释', false);
    expect(r.literals).toEqual(['C:\\path\\', '后']);
  });

  it('块注释跨行不会吃掉后续代码', () => {
    const r = stripAndCollect('int a; /* 跨行\n注释 */ const char* s = "保留";', false);
    expect(r.literals).toEqual(['保留']);
    expect(r.cleaned).toContain('保留');
    expect(r.cleaned).not.toContain('注释');
  });
});

describe('stripAndCollectPy（Python 注释剥离）', () => {
  it('字符串内的 # 不是注释，真实 # 注释被剥离', () => {
    const r = stripAndCollectPy('s = "值 # 不是注释"  # 真注释汉字\nt = \'好\'');
    expect(r.literals).toEqual(['值 # 不是注释', '好']);
    expect(r.cleaned).not.toContain('真注释汉字');
  });

  it('三引号字符串与转义', () => {
    const r = stripAndCollectPy('doc = """多行 "引号" # 非注释"""\nx = \'他说\\\'你好\\\'\' # 注释');
    expect(r.literals.length).toBe(2);
    expect(r.literals[0]).toContain('多行 "引号" # 非注释');
    expect(r.literals[1]).toBe("他说'你好'");
  });

  it('raw 字符串保留反斜杠', () => {
    const r = stripAndCollectPy('p = r"C:\\new\\temp" # 注释');
    expect(r.literals).toEqual(['C:\\new\\temp']);
  });

  it('注释符号在字符串里不会截断后续代码', () => {
    const r = stripAndCollectPy("a = '#' ; b = '后续汉字' # 注释汉字");
    expect(r.literals).toEqual(['#', '后续汉字']);
    expect(r.cleaned).not.toContain('注释汉字');
  });
});

describe('字符过滤与提取', () => {
  it('cjk：仅中文及全角符号', () => {
    expect(extractFromText('温度25℃，ok！', 'cjk')).toEqual(['温', '度', '℃', '，', '！']);
  });
  it('cjkascii：中文 + ASCII 可打印，排除空格/换行/制表', () => {
    expect(extractFromText('A b\t1\n中', 'cjkascii')).toEqual(['A', 'b', '1', '中']);
  });
  it('all：全部非空白字符（含控制字符之外的符号）', () => {
    expect(extractFromText('α β\t✓\n', 'all')).toEqual(['α', 'β', '✓']);
  });
  it('自动去重并保持出现顺序', () => {
    expect(extractFromText('你好你好世界', 'cjk')).toEqual(['你', '好', '世', '界']);
  });
  it('charPassesFilter 排除控制字符', () => {
    expect(charPassesFilter('\n', 'all')).toBe(false);
    expect(charPassesFilter('\t', 'all')).toBe(false);
    expect(charPassesFilter('\u0000', 'all')).toBe(false);
    expect(charPassesFilter(' ', 'all')).toBe(false);
  });
});

describe('scanSourceText', () => {
  const files = [
    {
      name: 'main.c',
      text: [
        '#include "oled.h"',
        '// 注释里的汉字不应提取',
        'const char* t1 = "温度：25℃";',
        'const char* t2 = "http://a.b" ;',
        'const char* t3 = "/* not comment */";',
        'const char* t4 = "他说\\"你好\\"";',
        '/* 块注释 汉字 */',
        'const char* t5 = "OK 100%";',
      ].join('\n'),
    },
  ];

  it('默认：仅字符串字面量 + 中文与 ASCII', () => {
    const r = scanSourceText(files);
    expect(r.chars).toContain('温');
    expect(r.chars).toContain('他');
    expect(r.chars).toContain('"');
    expect(r.chars).toContain('h');
    expect(r.chars).toContain('t');
    expect(r.chars).toContain('p');
    expect(r.chars).toContain('/');
    expect(r.chars).toContain('*');
    // 注释里的汉字不应出现
    for (const ch of '注释块里不应提取') expect(r.chars).not.toContain(ch);
    // 不应有字符串外的代码字符（include 关键字里的 s、# 等不该出现；`#include "oled.h"` 的文件名属字面量）
    expect(r.chars).not.toContain('s');
    expect(r.chars).not.toContain('#');
    expect(r.stringLiterals).toBe(6); // 含 #include "oled.h" 的文件名字面量
    expect(r.perFile[0].lang).toBe('c');
  });

  it('cjk 过滤：只有中文与全角符号', () => {
    const r = scanSourceText(files, { filter: 'cjk' });
    expect(r.chars).toContain('温');
    expect(r.chars).toContain('℃');
    expect(r.chars).not.toContain('O');
    expect(r.chars).not.toContain('h');
  });

  it('all 模式：包含注释外代码里的符号', () => {
    const r = scanSourceText(files, { mode: 'all', filter: 'all' });
    expect(r.chars).toContain('#');
    expect(r.chars).toContain(';');
    expect(r.chars).not.toContain('注'); // 注释已剥离
  });

  it('plain 文本：无论模式都按全部文本', () => {
    const r = scanSourceText([{ name: 'a.txt', text: '你好 World 123' }], { mode: 'strings' });
    expect(r.chars).toEqual(['你', '好', 'W', 'o', 'r', 'l', 'd', '1', '2', '3']);
  });

  it('多文件合并去重', () => {
    const r = scanSourceText([
      { name: 'a.c', text: 'const char* a = "你好";' },
      { name: 'b.py', text: 's = "好世界"' },
    ]);
    expect(r.chars).toEqual(['你', '好', '世', '界']);
    expect(r.perFile.length).toBe(2);
    expect(r.perFile[1].lang).toBe('python');
  });

  it('Python 源码：字符串里的 # 与注释分离', () => {
    const r = scanSourceText([
      { name: 'app.py', text: '# 注释汉字\nmsg = "温度 # 值"\nother = 1  # 汉字注释' },
    ], { filter: 'cjk' });
    expect(r.chars).toEqual(['温', '度', '值']);
    expect(r.chars).not.toContain('注');
    expect(r.chars).not.toContain('释');
  });
});

describe('diffCharset', () => {
  it('新增 / 已存在 / 死字分组正确', () => {
    const d = diffCharset(['甲', '乙', '丙', '丁'], ['丙', '丁', '戊', '己']);
    expect(d.added).toEqual(['戊', '己']);
    expect(d.existing).toEqual(['丙', '丁']);
    expect(d.dead).toEqual(['甲', '乙']);
  });
  it('空集合边界', () => {
    expect(diffCharset([], ['A'])).toEqual({ added: ['A'], existing: [], dead: [] });
    expect(diffCharset(['A'], [])).toEqual({ added: [], existing: [], dead: ['A'] });
    expect(diffCharset([], [])).toEqual({ added: [], existing: [], dead: [] });
  });
});
