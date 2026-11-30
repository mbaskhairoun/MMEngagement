import Image from "next/image";
import styles from "./ArchPhoto.module.css";

type Props = {
  src: string;
  alt: string;
  /** CSS aspect-ratio for the frame, e.g. "3 / 4". */
  aspect?: string;
  sizes: string;
  priority?: boolean;
  /** Kept for existing callers; the wooden frame has no offset outline. */
  outline?: "left" | "right";
  /** object-position for the crop. */
  focus?: string;
  className?: string;
};

/** Photo behind a cream mat in a photographed, round-topped teak frame. */
export function ArchPhoto({ src, alt, aspect = "3 / 4", sizes, priority = false, focus = "50% 35%", className }: Props) {
  return (
    <figure className={[styles.frame, className].filter(Boolean).join(" ")} style={{ aspectRatio: aspect }}>
      <div className={styles.mat}>
        <div className={styles.window}>
          <Image
            src={src}
            alt={alt}
            fill
            sizes={sizes}
            priority={priority}
            className={styles.img}
            style={{ objectPosition: focus }}
          />
        </div>
      </div>
      <div className={styles.wood} aria-hidden="true" />
    </figure>
  );
}
