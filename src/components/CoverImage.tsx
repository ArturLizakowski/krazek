import { useState } from 'react'

interface CoverImageProps {
  src?: string
  alt: string
  className?: string
  /** Eager-load covers that are visible immediately (e.g. the release header). */
  eager?: boolean
}

/** Cover art with a record-shaped placeholder when the image is missing or fails to load. */
export function CoverImage({ src, alt, className = '', eager }: CoverImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const showImage = src && failedSrc !== src

  return (
    <div className={`relative overflow-hidden bg-surface-2 ${className}`}>
      {showImage ? (
        <img
          src={src}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <div role="img" aria-label={alt} className="flex h-full w-full items-center justify-center">
          <span className="groove relative block aspect-square w-3/4 rounded-full bg-text/85">
            <span className="absolute inset-[36%] rounded-full bg-accent" />
            <span className="absolute inset-[47%] rounded-full bg-surface-2" />
          </span>
        </div>
      )}
    </div>
  )
}
