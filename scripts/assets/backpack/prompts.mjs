// 背包素材的提示词表。
//
// 唱片：MiniMax Music 3 的 caption（曲风）与 lyrics（歌词）。
// 写真：qwen image edit 的提示词（基于 Miya 形象改图）。
// 小玩意：z-image 的白底静物提示词，抠白幕后是透明 PNG。

/** 二十首歌的曲风与歌词。 */
export const RECORD_PROMPTS = [
  {
    id: 'r01',
    genre: 'Lo-fi hip-hop / chillhop',
    caption:
      'Global Metadata: Lo-fi hip-hop, chillhop. 76 BPM, D flat major. Rainy afternoon mood, warm and slightly melancholic.\n\nVocal Details: Soft breathy female vocal, half-sung half-spoken, sitting low in the mix. Sparse murmured harmonies, occasional wordless hums drenched in spring reverb.\n\nArrangement: Dusty boom-bap drums with a soft thumping kick, brushed hi-hats, low round sub bass, warm Rhodes chords with slow chorus wobble. Heavy vinyl crackle and tape hiss as texture. Rain ambience underneath. Intro: rain and crackle alone, Rhodes fading in. Verses minimal. Chorus: full drums, wide pad. Outro: elements drop away one by one until only rain remains.',
    lyrics:
      '[Intro]\n（雨声）\nHmm... mmm...\n\n[Verse]\n雨点敲着窗，数到第七下\n我才想起今天什么也没说\n杯子凉了很久，懒得去热\n就让这样吧\n\n[Chorus]\n雨天的窗啊，你替我记着\n那些我没讲完的话\n雨天的窗啊，慢慢地落\n像有人在轻轻说没关系\n\n[Verse]\n街上的人都走得比我快\n只有影子陪我慢下来\n如果今天必须结束\n那就在这里停一会儿吧\n\n[Chorus]\n雨天的窗啊，你替我记着\n那些我没讲完的话\n雨天的窗啊，慢慢地落\n像有人在轻轻说没关系\n\n[Outro]\n（雨声渐大）\nMmm... mmm...',
  },
  {
    id: 'r02',
    genre: 'Acoustic singer-songwriter',
    caption:
      'Global Metadata: Acoustic singer-songwriter, folk-pop. 92 BPM, A major, major scale. A lazy, sunlit afternoon where nothing happens and that is exactly the point.\n\nVocal Details: Warm close-mic female vocal, relaxed and conversational, slightly husky, natural phrasing that trails off at the end of lines. Gentle double-tracked harmonies on the chorus.\n\nArrangement: Fingerpicked acoustic guitar, brushed snare, warm bass, a soft piano answering the vocal in the second half. Light vinyl texture. Verse: guitar alone and voice. Chorus: piano and light percussion join. Bridge: everything drops to guitar and voice. Outro: last chord rings out into room tone.',
    lyrics:
      '[Intro]\n（吉他）\n嗯...\n\n[Verse]\n第四个下午\n阳光挪了一寸\n杯子里的水凉了\n我又忘了喝\n\n[Chorus]\n什么也没干的一天\n也是好的一天\n风从窗缝里进来\n替我把窗帘吹开\n\n[Verse]\n楼下有人在练琴\n一个音弹错了\n又从头来\n真好\n\n[Chorus]\n什么也没干的一天\n也是好的一天\n我把它折起来\n放进抽屉最上面\n\n[Outro]\n（吉他渐弱）\n嗯...',
  },
  {
    id: 'r03',
    genre: 'Dream pop',
    caption:
      'Global Metadata: Dream pop, shoegaze haze. 84 BPM, F sharp minor. The exact moment of neither full nor empty, warm and suspended.\n\nVocal Details: Airy female vocal, very close and soft, almost whispered, layered with itself many times into a wash of voices. No vibrato, no drama.\n\nArrangement: Reverb-drenched electric guitar swells, soft synth pad, minimal drum machine pulse, deep warm sub bass. Long silences between sections. The whole track breathes in and out slowly.',
    lyrics:
      '[Intro]\n（Aaah...）\n\n[Verse]\n不满，也不满\n太阳挂在两棵树的中间\n谁也不催谁\n\n[Chorus]\n小满，小满\n停在刚刚好的地方\n不圆满的圆满\n刚刚好的傍晚\n\n[Verse]\n风把窗帘吹成帆\n我又放下书签\n\n[Chorus]\n小满，小满\n停在刚刚好的地方\n不圆满的圆满\n刚刚好的傍晚\n\n[Outro]\n（Aaah... aah...）',
  },
  {
    id: 'r04',
    genre: 'Warm acoustic bossa nova',
    caption:
      'Global Metadata: Bossa nova, warm acoustic jazz. 108 BPM, F major. Late evening, one small pool of lamplight and a lot of dark around it.\n\nVocal Details: Smooth, low, unhurried female vocal, a little smoky, phrasing that stays behind the beat. Soft harmonized thirds on the chorus.\n\nArrangement: Nylon-string guitar bossa comping, upright bass walking softly, brushed snare and rim shot, muted vibraphone, a distant electric piano. Intimate, close-mic, room ambience audible. Vocals stay sparse with plenty of instrumental space.',
    lyrics:
      '[Intro]\n（吉他与贝斯）\n\n[Verse]\n灯下黑\n只剩一小块地方是暖的\n我把书翻到那一页\n没再往下读\n\n[Chorus]\n台灯下，台灯下\n今晚的夜很长\n台灯下，台灯下\n我先不睡\n\n[Verse]\n笔停在纸上\n时间就慢了下来\n\n[Chorus]\n台灯下，台灯下\n今晚的夜很长\n台灯下，台灯下\n我先不睡\n\n[Outro]\n（渐弱）',
  },
  {
    id: 'r05',
    genre: 'Indie folk',
    caption:
      'Global Metadata: Indie folk, minimal acoustic. 68 BPM, G major. A slow walk taken twice as long as usual, unhurried and contented.\n\nVocal Details: Gentle female vocal, slightly hoarse, singing plainly without ornamentation, occasional half-laugh in the middle of a line.\n\nArrangement: Fingerpicked guitar, upright bass, a single snare hit on the backbeat, distant glockenspiel, soft room sound. Very little production, lots of space between the notes.',
    lyrics:
      '[Intro]\n（吉他）\n\n[Verse]\n慢一点走\n把脚步放到两倍长\n路会变长\n人也会变慢\n\n[Chorus]\n慢一点走，慢一点走\n反正没有人赶我\n慢一点走，慢一点走\n天黑之前会到的\n\n[Verse]\n影子拖在身后\n比我先到家\n\n[Chorus]\n慢一点走，慢一点走\n反正没有人赶我\n慢一点 walk，慢一点走\n天黑之前会到的\n\n[Outro]\n（吉他）\n嗯...',
  },
  {
    id: 'r06',
    genre: 'Post-rock instrumental',
    caption:
      'Global Metadata: Post-rock instrumental, no vocals. 100 BPM, A minor. Rain landing on a tin roof, the whole street answering.\n\nVocal Details: No vocals at all. Instead, layered electric guitars fading in and out like weather, and a single distant male shout sample far in the back, barely audible.\n\nArrangement: Clean tremolo guitar arpeggios, huge reverbed swells, driving but restrained drums, deep bass. Long builds that break and restart. Rain ambience under the entire track.',
    lyrics:
      '[Intro]\n（雨打铁皮）\n\n[Verse]\n（器乐）\n\n[Chorus]\n（器乐渐强）\n\n[Verse]\n（器乐）\n\n[Chorus]\n（器乐高潮）\n\n[Outro]\n（雨声渐弱）',
  },
  {
    id: 'r07',
    genre: 'Ambient piano ballad',
    caption:
      'Global Metadata: Ambient piano ballad. 60 BPM, E flat major. An empty room waiting for someone who has not come yet.\n\nVocal Details: Very distant, reverberant female vocal, almost a texture rather than a melody, entering only in the second half.\n\nArrangement: Felt piano with a soft, close mic, warm analog pad, brushed drums entering late, long reverb tails. Generous silence between phrases. The track breathes slowly and never resolves too quickly.',
    lyrics:
      '[Intro]\n（钢琴）\n\n[Verse]\n空房间的声音\n一直在等谁\n我把灯留着\n省得它寂寞\n\n[Chorus]\n你来之前\n这里只有钟摆\n你来之前\n风都是回声\n\n[Verse]\n杯子摆两只\n一只先空着\n\n[Chorus]\n你来之前\n这里只有钟摆\n你来之前\n风都是回声\n\n[Outro]\n（钢琴渐远）',
  },
  {
    id: 'r08',
    genre: 'Downtempo electronic',
    caption:
      'Global Metadata: Downtempo electronic, minimal chill. 90 BPM, C major. Half a glass of water left until it went cold and nobody moved.\n\nVocal Details: Soft processed female vocal, chopped into tiny fragments, mostly consonants and breath, one long sustained vowel per phrase.\n\nArrangement: Muted electric piano, sub bass, brushed percussion, vinyl crackle, sparse hi-hat, occasional reversed swell. Very restrained and clean.',
    lyrics:
      '[Intro]\n（电钢琴）\n\n[Verse]\n喝了一半\n就忘了\n放到凉了\n也没人管\n\n[Chorus]\n半杯水，半杯水\n凉在桌角上\n半杯水，半杯水\n也挺好\n\n[Verse]\n水没有错\n错的是忘了喝\n\n[Chorus]\n半杯水，半杯水\n凉在桌角上\n半杯水，半杯水\n也挺好\n\n[Outro]\n（渐弱）',
  },
  {
    id: 'r09',
    genre: 'Playful jazzy hop',
    caption:
      'Global Metadata: Jazzy hip-hop, playful and light. 96 BPM, B flat major. A paper airplane folded at the window sill, with an invisible route to the balcony.\n\nVocal Details: Playful female vocal, quick and light, with a smile in it, some clipped syllables and little rhythmic kicks at the end of lines.\n\nArrangement: Upright bass walking, brushed drums, jazzy electric piano stabs, muted trumpet playing a simple melodic figure, hand claps. Bouncy and light throughout.',
    lyrics:
      '[Intro]\n（贝斯与鼓刷）\n\n[Verse]\n折一架纸飞机\n从窗台出发\n航线看不见\n但我知道往哪\n\n[Chorus]\n纸飞机航线\n窗台到阳台\n纸飞机航线\n今天也准时\n\n[Verse]\n落在谁头上\n都是好事\n\n[Chorus]\n纸飞机航线\n窗台到阳台\n纸飞机航线\n今天也准时\n\n[Outro]\n（拍手）',
  },
  {
    id: 'r10',
    genre: 'Warm lo-fi piano',
    caption:
      'Global Metadata: Warm lo-fi piano, cozy. 72 BPM, C major. The temperature of a radiator drying socks, with a low bubbling underneath.\n\nVocal Details: Very soft female vocal, almost a murmur, lots of space around the words, occasional soft "mmm".\n\nArrangement: Worn felt piano, soft round bass, gentle shaker, tape wobble, a low rumbling noise bed like a heating system. Comfortable and slow, no big moments.',
    lyrics:
      '[Intro]\n（钢琴）\n\n[Verse]\n暖气片咕噜咕噜\n袜子挂在上面\n屋里是暖的\n外面是别的季节\n\n[Chorus]\n咕噜，咕噜\n一整个下午\n咕噜，咕噜\n什么都不用做\n\n[Verse]\n手贴上去\n温温的\n\n[Chorus]\n咕噜，咕噜\n一整个下午\n咕噜，咕噜\n什么都不用做\n\n[Outro]\n（渐弱）',
  },
  {
    id: 'r11',
    genre: 'Light jazz shuffle',
    caption:
      'Global Metadata: Light jazz shuffle, kitchen afternoon. 104 BPM, B major. Three in the afternoon and there is light in the kitchen.\n\nVocal Details: Smooth relaxed female vocal with a smile, swinging phrasing, easy and conversational.\n\nArrangement: Walking bass, brush kit, muted trumpet and soft guitar, gentle vibraphone, light organ. Breezy, midtempo, small and sunny.',
    lyrics:
      '[Intro]\n（萨克斯与贝斯）\n\n[Verse]\n三点钟的厨房\n光斜着进来\n水在慢慢烧\n我就站在旁边\n\n[Chorus]\n三点，三点\n厨房里有光\n三点，三点\n什么都不急\n\n[Verse]\n勺子在锅里转\n一圈又一圈\n\n[Chorus]\n三点，三点\n厨房里有光\n三点，三点\n什么都不急\n\n[Outro]\n（乐器渐弱）',
  },
  {
    id: 'r12',
    genre: 'Ambient noise texture',
    caption:
      'Global Metadata: Ambient noise texture, almost musical. 55 BPM, D minor. Turning noise into quiet, a study of small household sounds.\n\nVocal Details: No lyrics, only a very distant, heavily reverbed female humming, so faint it might be the radiator.\n\nArrangement: Field-recording textures, tape hiss, filtered noise swells, a low sine drone, sparse metallic pings, distant room tone. Extremely minimal, no drums, no clear melody.',
    lyrics:
      '[Intro]\n（环境噪声）\n\n[Verse]\n（器乐）\n\n[Chorus]\n（器乐）\n\n[Outro]\n（渐弱）',
  },
  {
    id: 'r13',
    genre: 'Gentle city pop',
    caption:
      'Global Metadata: Gentle city pop, nostalgic. 98 BPM, F major. An old sweater, and always noticing the pilling first.\n\nVocal Details: Warm female vocal with a light vibrato, floating and friendly, close harmony thirds on the chorus.\n\nArrangement: Round electric piano, slap bass, soft drums, clean guitar arpeggios, a subtle string pad. Smooth and unhurried, gently nostalgic.',
    lyrics:
      '[Intro]\n（电钢琴）\n\n[Verse]\n旧毛衣起了球\n我总是先看到\n第二颗在袖口\n第三颗藏起来\n\n[Chorus]\n旧毛衣，旧毛衣\n穿着它就不想动\n旧毛衣，旧毛衣\n像一个旧朋友\n\n[Verse]\n洗过很多次\n还是那个味道\n\n[Chorus]\n旧毛衣，旧毛衣\n穿着它就不想动\n旧毛衣，旧毛衣\n像一个旧朋友\n\n[Outro]\n（渐弱）',
  },
  {
    id: 'r14',
    genre: 'Progressive ambient',
    caption:
      'Global Metadata: Progressive ambient, slow build. 62 BPM, A minor. How long a day is, depends entirely on whether you are listening.\n\nVocal Details: Wordless female vocalise, long sustained tones, layered and processed, appearing only at the peak.\n\nArrangement: Pulsing analog arpeggio, deep sub bass, granular pads, slow filter sweeps, distant piano notes, a very slow build across four minutes. Percussion enters only in the last third and is soft and pulsing.',
    lyrics:
      '[Intro]\n（合成器）\n\n[Verse]\n（人声哼鸣）\n\n[Chorus]\n（器乐渐强）\n\n[Verse]\n（器乐）\n\n[Chorus]\n（器乐高潮）\n\n[Outro]\n（渐弱）',
  },
  {
    id: 'r15',
    genre: 'Music box style pop',
    caption:
      'Global Metadata: Music-box inspired indie pop, delicate. 88 BPM, G major. A blue marble spinning like a tiny planet.\n\nVocal Details: Small, clear, childlike-adjacent female vocal, close and dry, with a music box doubling her melody an octave up.\n\nArrangement: Celesta and music box, pizzicato strings, light claps, soft kick, gentle shaker. Sparkly and precise, nothing heavy.',
    lyrics:
      '[Intro]\n（八音盒）\n\n[Verse]\n蓝色的那颗\n转起来像星球\n我数到二十七\n它还没停\n\n[Chorus]\n玻璃弹珠，玻璃弹珠\n装着一点下午的光\n玻璃弹珠，玻璃弹珠\n我陪你转一会儿\n\n[Verse]\n放回花盆下\n下次再找\n\n[Chorus]\n玻璃弹珠，玻璃弹珠\n装着一点下午的光\n玻璃弹珠，玻璃弹珠\n我陪你转一会儿\n\n[Outro]\n（八音盒渐弱）',
  },
  {
    id: 'r16',
    genre: 'Winter ambient folk',
    caption:
      'Global Metadata: Winter ambient folk. 66 BPM, E minor. Fogged window, a crooked sun drawn on the glass.\n\nVocal Details: Breathy, hushed female vocal, half of it swallowed by reverb, as if sung from inside a coat.\n\nArrangement: Nylon guitar, felt piano, brushed snare, bowed cymbal texture, distant wind noise, sparse and cold but warm inside.',
    lyrics:
      '[Intro]\n（风）\n\n[Verse]\n玻璃上全是雾\n我画了一个歪太阳\n它一会儿就化了\n\n[Chorus]\n冬天的窗台\n什么都冻着\n只有那点雾\n是热的\n\n[Verse]\n我把手贴上去\n\n[Chorus]\n冬天的窗台\n什么都冻着\n只有那点雾\n是热的\n\n[Outro]\n（风渐弱）',
  },
  {
    id: 'r17',
    genre: 'Indie acoustic, whispered',
    caption:
      'Global Metadata: Indie acoustic, whispered. 74 BPM, D major. Things said to the wind, on the assumption that the wind keeps them.\n\nVocal Details: Almost entirely whispered female vocal, very close to the mic, intimate and private, with the wind noise still audible underneath.\n\nArrangement: One acoustic guitar, a soft cello drone, sparse piano notes, room ambience and wind. Intimate, unproduced, close.',
    lyrics:
      '[Intro]\n（风与吉他）\n\n[Verse]\n说给风听\n风会替我保守秘密\n我把话说得很轻\n怕被谁听见\n\n[Chorus]\n说给风听\n说一句就好\n说给风听\n它不会回答\n\n[Verse]\n这样就够了\n\n[Chorus]\n说给风听\n说一句就好\n说给风听\n它不会回答\n\n[Outro]\n（风）',
  },
  {
    id: 'r18',
    genre: 'Dark ambient piano',
    caption:
      'Global Metadata: Dark ambient piano. 58 BPM, C sharp minor. After the lights go off the room finally starts talking.\n\nVocal Details: Very low, husky female vocal, almost sub-vocal, phrases emerging from the noise and dissolving again.\n\nArrangement: Prepared piano with prepared strings and felt, deep sub drones, tape hiss, occasional metallic resonance, no drums. Slow, dark, textured.',
    lyrics:
      '[Intro]\n（钢琴低鸣）\n\n[Verse]\n灯下黑\n房间开始说话\n我听不清\n但它在\n\n[Chorus]\n灯下黑，灯下黑\n所有东西都在\n灯下黑，灯下黑\n我也在\n\n[Outro]\n（渐弱）',
  },
  {
    id: 'r19',
    genre: 'Lo-fi city walk',
    caption:
      'Global Metadata: Lo-fi city walk, gentle hip-hop. 84 BPM, E minor. Streetlights going backwards one by one on the way home.\n\nVocal Details: Relaxed female vocal, low and close, half-sung, with a lot of space between words.\n\nArrangement: Dusty drums, warm upright bass, jazzy Rhodes chords, muted vinyl crackle, faint traffic noise sampled and faded in. Night-drive feeling without driving.',
    lyrics:
      '[Intro]\n（雨与贝斯）\n\n[Verse]\n路灯一盏一盏\n往后退\n我数着\n数到第七盏\n\n[Chorus]\n回家路上\n影子被拉得很长\n回家路上\n今天就这样结束也好\n\n[Verse]\n还有三盏\n\n[Chorus]\n回家路上\n影子被拉得很长\n回家路上\n今天就这样结束也好\n\n[Outro]\n（渐弱）',
  },
  {
    id: 'r20',
    genre: 'Soft piano pop',
    caption:
      'Global Metadata: Soft piano pop, tender. 80 BPM, D major. The same first song every single morning, and it never gets old.\n\nVocal Details: Warm, clear female vocal, gently smiling, with a light echo of a second take layered underneath.\n\nArrangement: Bright piano, soft claps, warm bass, glockenspiel accents, light strings entering in the chorus. Fresh, simple, repeatable.',
    lyrics:
      '[Intro]\n（钢琴）\n\n[Verse]\n每天醒来\n第一首是同一首\n唱到第二遍\n才有精神\n\n[Chorus]\n第一首歌\n先把今天打开\n第一首歌\n让我准备好\n\n[Verse]\n窗外的光\n比闹钟先到\n\n[Chorus]\n第一首歌\n先把今天打开\n第一首歌\n让我准备好\n\n[Outro]\n（钢琴渐弱）',
  },
];

/** 二十张唱片封面（z-image 出图，无文字）。 */
export const RECORD_COVERS = [
  { id: 'r01', prompt: 'a rainy window at dusk with water drops running down the glass and a small warm lamp behind it' },
  { id: 'r02', prompt: 'an empty sunlit afternoon room with a chair, a cup and dust motes in the light' },
  { id: 'r03', prompt: 'a tree branch heavy with pale blossoms against a soft hazy sky, nothing full and nothing empty' },
  { id: 'r04', prompt: 'a single desk lamp lighting a small pool of a dark wooden desk' },
  { id: 'r05', prompt: 'a quiet footpath lined with trees seen from above, long afternoon shadows' },
  { id: 'r06', prompt: 'a corrugated tin roof in the rain at night, a single street lamp glowing' },
  { id: 'r07', prompt: 'an empty room with two cups on the table, one of them untouched' },
  { id: 'r08', prompt: 'a half-full glass of water on a table corner, cool morning light' },
  { id: 'r09', prompt: 'a paper airplane resting on a windowsill, ready to be thrown' },
  { id: 'r10', prompt: 'a warm old radiator under a window with a pair of socks drying on it' },
  { id: 'r11', prompt: 'a small kitchen in the afternoon with light falling across the counter' },
  { id: 'r12', prompt: 'an abstract soft texture of quiet household noise, blurred shapes and warm grain' },
  { id: 'r13', prompt: 'a folded knitted sweater in warm oatmeal color on a wooden chair' },
  { id: 'r14', prompt: 'a long dusk horizon with slow glowing bands of light, a long day' },
  { id: 'r15', prompt: 'a single blue glass marble resting on a windowsill, tiny and luminous' },
  { id: 'r16', prompt: 'a frosted winter window with a hand-drawn crooked sun melting into the fog' },
  { id: 'r17', prompt: 'wind blowing through dry grass and a field of evening light, a whispered secret' },
  { id: 'r18', prompt: 'a dark bedroom with only the faint outline of a bed, the room talking in the shadows' },
  { id: 'r19', prompt: 'a row of street lamps receding down a night street, wet pavement' },
  { id: 'r20', prompt: 'an open window at dawn with a small radio on the sill, the first song of the day' },
];

/**
 * 二十张写真。
 *
 * `bg` 是背景（z-image 出空景），`pose` 是她在画面里做什么（qwen 改图用）。
 */
export const PHOTO_PROMPTS = [
  { id: 'p01', bg: 'a quiet room with a tall window in the late afternoon, warm sunlight, sheer curtain, wooden floor', pose: 'she sits on the window sill, sunlight falling across her shoulder, looking slightly away from the camera, calm and thoughtful' },
  { id: 'p02', bg: 'a rainy street at dusk, blurred street lights, wet pavement, dark blue and amber tones', pose: 'she stands on the pavement with her hair slightly wet and drops on her shoulders, looking at the camera quietly' },
  { id: 'p03', bg: 'a tidy wooden desk by a window, notebook, pen and a cup, soft daylight, study room', pose: 'she sits at the desk writing in a notebook, pen in hand, glancing up' },
  { id: 'p04', bg: 'a small home kitchen at dusk, a pot on the stove, warm tungsten light, tiled wall', pose: 'she stands at the counter stirring a pot, steam rising, a gentle smile' },
  { id: 'p05', bg: 'a balcony with laundry drying on a line, bright blue sky, distant rooftops, breeze', pose: 'she stands on the balcony, hair lifting in the wind, one hand on the railing' },
  { id: 'p06', bg: 'a bedroom in the morning, unmade bed with soft blankets, sheer curtains glowing with first light', pose: 'she sits on the bed wrapped in a blanket, hair loose, sleepy and soft' },
  { id: 'p07', bg: 'a living room with a large fabric sofa and a floor lamp, warm evening light', pose: 'she is curled up on the sofa with a cushion, knees drawn up, relaxed' },
  { id: 'p08', bg: 'a bright minimal room with a plain white wall and a wooden table, natural light', pose: 'she stands holding a small vase with a few branches, looking at the vase' },
  { id: 'p09', bg: 'a dim apartment stairwell landing, metal railing, warm ceiling light', pose: 'she stands by the railing with one hand on it, looking down the stairs' },
  { id: 'p10', bg: 'a quiet street on a snowy day, soft white snowfall, pale grey sky, bare trees', pose: 'she stands in the snow holding out her hand, breath visible in the cold air' },
  { id: 'p11', bg: 'a night street under a single lamp, wet asphalt, long shadows, cinematic', pose: 'she walks under the street lamp, her shadow stretching long behind her' },
  { id: 'p12', bg: 'a cozy room with a woven rug, a low wooden table and warm window light', pose: 'she sits on the floor in a knitted sweater with a cat resting on her lap' },
  { id: 'p13', bg: 'outside a convenience store at night, neon signage, steam from a hot food stall, wet ground', pose: 'she stands in front of the stall with a warm cup in her hands, the steam in front of her face' },
  { id: 'p14', bg: 'an empty train station platform at dusk, tracks and a distant sign, soft evening light', pose: 'she waits on the platform with a bag at her side, looking down the track' },
  { id: 'p15', bg: 'a sunlit corner of a room with paper and brushes on the floor, warm afternoon light', pose: 'she sits on the floor drawing on paper, brush in hand, absorbed' },
  { id: 'p16', bg: 'a bedroom with a tall mirror, soft grey light through the curtains', pose: 'she stands in front of the mirror, unposed, looking at her reflection' },
  { id: 'p17', bg: 'a small garden with potted plants, watering can, dappled sunlight through leaves', pose: 'she waters the plants, sun on her hair' },
  { id: 'p18', bg: 'a rainy street at blue hour, wet pavement reflecting lights, dark sky', pose: 'she holds an umbrella tilted slightly toward the camera, rain behind her' },
  { id: 'p19', bg: 'a dark desk at night with a computer screen glowing blue, everything else in shadow', pose: 'she sits at the screen, her face lit blue by the display' },
  { id: 'p20', bg: 'a plain soft studio background in warm grey, gentle gradient', pose: 'she faces the camera directly in a close-up, a small smile, natural light on her face' },
];

/**
 * 二十件新小玩意的白底静物提示词（z-image）。
 *
 * 画风跟已有的十二件一致：柔软的扁平插画、淡彩、贴纸感。
 */
export const TRINKET_PROMPTS = [
  { id: 'thimble', prompt: 'a small antique brass sewing thimble' },
  { id: 'candywrapper', prompt: 'a crumpled sweet wrapper twisted at both ends' },
  { id: 'pencilstub', prompt: 'a short stub of a used yellow pencil with a sharpened tip' },
  { id: 'glassbottle', prompt: 'a small empty glass bottle with a narrow neck' },
  { id: 'stamp', prompt: 'a single old postage stamp with perforated edges' },
  { id: 'hourglass', prompt: 'a small wooden hourglass with sand in the lower bulb' },
  { id: 'magnet', prompt: 'a small round ceramic fridge magnet with a faded blue pattern' },
  { id: 'bandaid', prompt: 'a single adhesive bandage with a crumpled wrapper' },
  { id: 'filmroll', prompt: 'a rolled up 35mm film canister with a paper label' },
  { id: 'oldphoto', prompt: 'an old printed photograph with curled corners' },
  { id: 'harmonica', prompt: 'a small chrome harmonica lying closed' },
  { id: 'compass', prompt: 'a small brass pocket compass with the lid open' },
  { id: 'silverpin', prompt: 'a slender silver hairpin with a small plum blossom on top' },
  { id: 'glassbadge', prompt: 'a small round glass badge with a faded emblem inside' },
  { id: 'umbrella', prompt: 'a folded compact umbrella with a wooden handle' },
  { id: 'tinfrog', prompt: 'a small tin toy frog with a wind-up key' },
  { id: 'pearlnecklace', prompt: 'a short strand of pearls tied with a thin ribbon' },
  { id: 'letter', prompt: 'a folded handwritten letter sealed with wax' },
  { id: 'ferriswheel', prompt: 'a small keychain charm shaped like a ferris wheel' },
  { id: 'planetmodel', prompt: 'a small model of a ringed planet on a wooden stand' },
];

/** 小玩意图样的提示词后缀：统一的画风与白底。 */
export const TRINKET_STYLE =
  'cute minimal flat illustration, soft pastel colors, gentle gradient shading, clean simple shapes, '
  + 'thin soft outlines, centered, isolated on a plain white background, sticker style, no shadow, no text';
