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

/** Photo in a round-topped teak frame, behind a cream mat with a bevelled window. */
export function ArchPhoto({ src, alt, aspect = "3 / 4", sizes, priority = false, focus = "50% 35%", className }: Props) {
  return (
    <figure className={[styles.frame, className].filter(Boolean).join(" ")} style={{ aspectRatio: aspect }}>
      <div className={styles.wood}>
        <div className={styles.rail} />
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
      </div>
    </figure>
  );
}
