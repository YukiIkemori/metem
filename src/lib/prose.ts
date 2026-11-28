// 旅行記の本文（content/posts の HTML）を頁に出す形にする。文章には触れない。
// 画像だけ、縮小版を使い、押すと拡大（Viewer）が開くようにする。
import { srcset, variant, type Img } from './site';

export function prose(html: string, images: Img[]) {
  let i = 0;
  return html.replace(/<figure>\s*(<img\b[^>]*>)\s*<\/figure>/g, (whole, tag: string) => {
    const src = tag.match(/\ssrc="([^"]+)"/)?.[1];
    const k = images.findIndex((im, j) => j >= i && im.src === src);
    if (!src || k < 0) return whole;
    i = k + 1;
    const im = images[k];
    const alt = tag.match(/\salt="([^"]*)"/)?.[1] ?? '';
    // 旧サイトの alt にはファイル名（A_DSC00031 など）が入っているものがある。読み上げで意味をなさないので空にする
    const altOut = /^[A-Za-z0-9_\-]+$/.test(alt) ? '' : alt;
    const narrow = im.width < 720;
    return `<figure class="fig${narrow ? ' fig-narrow' : ''}"><a href="${im.src}" data-view="${k}">` +
      `<img src="${variant(im.src, 1200)}" srcset="${srcset(im)}" sizes="(min-width: 1000px) 960px, 100vw" ` +
      `width="${im.width}" height="${im.height}" alt="${altOut}" loading="lazy" decoding="async"></a></figure>`;
  });
}
