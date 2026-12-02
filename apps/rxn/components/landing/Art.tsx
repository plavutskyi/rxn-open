import { getImageProps, type StaticImageData } from 'next/image';

/** The desk's picture on a computer, the phone's on a phone: one `<picture>` with both, never both downloaded. */
export function Art({ desk, phone, alt, sizes, priority = false, className, from = 761 }: { desk: StaticImageData; phone: StaticImageData; alt: string; sizes: readonly [desk: string, phone: string]; priority?: boolean; className?: string; from?: number }) {
  // `priority` only stops the picture waiting for the scroll; the browser takes one that opens the page first of its pictures when told so.
  const common = { alt, quality: 82, priority, fetchPriority: priority ? ('high' as const) : undefined };
  const deskProps = getImageProps({ ...common, src: desk, sizes: sizes[0] }).props;
  const { srcSet: phoneSet, sizes: phoneSizes, ...img } = getImageProps({ ...common, src: phone, sizes: sizes[1] }).props;
  return (
    <picture className={className}>
      <source media={`(min-width: ${from}px)`} srcSet={deskProps.srcSet} sizes={deskProps.sizes} width={deskProps.width} height={deskProps.height} />
      <img {...img} srcSet={phoneSet} sizes={phoneSizes} alt={alt} />
    </picture>
  );
}
