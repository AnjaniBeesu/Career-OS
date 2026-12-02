import type { ImgHTMLAttributes } from 'react';

type ResponsiveImageProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'srcSet'> & {
  src: string;
  avifSrcSet?: string;
  webpSrcSet?: string;
  fallbackSrcSet?: string;
  sizes?: string;
};

export function ResponsiveImage({
  src,
  avifSrcSet,
  webpSrcSet,
  fallbackSrcSet,
  sizes = '(max-width: 640px) 100vw, (max-width: 1024px) 80vw, 1200px',
  loading = 'lazy',
  decoding = 'async',
  ...imageProps
}: ResponsiveImageProps) {
  return (
    <picture>
      {avifSrcSet ? <source type="image/avif" srcSet={avifSrcSet} sizes={sizes} /> : null}
      {webpSrcSet ? <source type="image/webp" srcSet={webpSrcSet} sizes={sizes} /> : null}
      <img {...imageProps} src={src} srcSet={fallbackSrcSet} sizes={sizes} loading={loading} decoding={decoding} />
    </picture>
  );
}
