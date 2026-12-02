/**
 * 解码 Windows 命令的输出。
 *
 * 中文 Windows 的命令（cmd.exe、内建工具）输出常常是 GBK，
 * 而 Node 默认按 UTF-8 解——解出来是一串「ϵͳҲָ·」。
 * 那串乱码对模型等于没有信息：它读不懂报的是「找不到路径」还是别的，
 * 只能把同一条命令换个写法再试一遍，一遍一遍地耗步数。
 *
 * ## 一段坏字节不许拖垮整段输出
 *
 * 早先的做法是「UTF-8 严格解，失败就整段按 GBK 解」——
 * 而输出超长被截断时，断口常常正好切在一个多字节字符中间，
 * 于是**整段**都掉进 GBK 分支：明明是 UTF-8 的中文，
 * 全变成「锛歫ubao@36kr.com」这种乱码。
 *
 * 现在按「坏的有多严重」分级：
 * 1. 整段是 UTF-8 → 就用它；
 * 2. 只有**尾巴**那一个字符被切断了 → 砍掉那几字节，再解；
 * 3. 中间零星坏了几字节 → 宽松解，只坏那几个字；
 * 4. 坏得没法看（那就不是 UTF-8）→ 整段按 GBK 解。
 */

/**
 * 把命令输出解成能读的文本。
 *
 * @param {Buffer|string} buf 原始字节
 * @returns {string}
 */
export function decodeCommandOutput(buf) {
  const bytes = Buffer.isBuffer(buf) ? buf : Buffer.from(String(buf ?? ''), 'utf8');
  if (!bytes.length) return '';

  // 尾巴被截断的那几字节：先砍掉，再解。
  const cut = incompleteTail(bytes);
  const head = cut > 0 ? bytes.subarray(0, bytes.length - cut) : bytes;

  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(head);
  } catch {
    /* 往下走 */
  }

  // 宽松解：坏的地方变成替换符，好地方照样是原文。
  const lenient = new TextDecoder('utf-8').decode(head);
  if (onlyFewBroken(lenient, head.length)) return lenient;

  // 真的不是 UTF-8：GBK。
  try {
    return new TextDecoder('gbk').decode(bytes);
  } catch {
    return bytes.toString('utf8');
  }
}

/**
 * 尾巴上有几个字节是**断掉的多字节字符**。
 *
 * 截断只会切掉末尾，所以断口一定在最后：
 * 末尾几个续接字节（0x80-0xBF）加上它们前面那个起始字节，
 * 合起来不足一个完整字符 → 这几个字节整个丢掉。
 *
 * @param {Buffer} bytes
 * @returns {number} 要丢掉几个字节（0 = 没断）
 */
function incompleteTail(bytes) {
  const len = bytes.length;
  if (!len) return 0;
  let cont = 0;
  while (cont < 4 && isContinuation(bytes[len - 1 - cont])) cont += 1;
  if (cont === 0) {
    // 末尾只有一个起始字节：它自己就是断的。
    const last = bytes[len - 1];
    return isLead(last) && expectedLen(last) > 1 ? 1 : 0;
  }
  if (cont >= 4) return cont; // 前面没有起始字节，这几个字节是废的
  const lead = bytes[len - cont - 1];
  if (!isLead(lead)) return cont; // 前面不是起始字节，这几个续接字节是废的
  const have = 1 + cont;
  const total = expectedLen(lead);
  return have < total ? have : 0;
}

/** 这个字节是不是多字节字符的起始字节。 */
function isLead(b) {
  return (b & 0xe0) === 0xc0 || (b & 0xf0) === 0xe0 || (b & 0xf8) === 0xf0;
}

/** 这个字节是不是续接字节。 */
function isContinuation(b) {
  return (b & 0xc0) === 0x80;
}

/** 这个起始字节说明整个字符有几个字节。 */
function expectedLen(lead) {
  if ((lead & 0xe0) === 0xc0) return 2;
  if ((lead & 0xf0) === 0xe0) return 3;
  if ((lead & 0xf8) === 0xf0) return 4;
  return 1;
}

/**
 * 坏的地方少不少。
 *
 * **少**：这就是 UTF-8，只是碰坏了几字节——宽松解完基本能看。
 * **多**：那是 GBK（中文两字节，落到 UTF-8 里几乎全坏）——
 * 整段按 GBK 解才对。
 *
 * @param {string} text 宽松解出来的文本
 * @param {number} byteLen 原文字节数
 */
function onlyFewBroken(text, byteLen) {
  let broken = 0;
  for (const ch of text) {
    if (ch.codePointAt(0) === 0xfffd) broken += 1;
  }
  return broken <= 4 && broken * 20 <= byteLen;
}
