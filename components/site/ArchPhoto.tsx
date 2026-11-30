import Image from "next/image";
import styles from "./ArchPhoto.module.css";

type Props = {
  src: string;
  alt: string;
  /** CSS aspect-ratio for the frame, e.g. "3 / 4". */
  aspect?: string;
  sizes: string;
  priority?: boolean;
  /** Kept for existing callers; the mounted frame has no offset outline. */
  outline?: "left" | "right";
  /** object-position for the crop. */
  focus?: string;
  className?: string;
};

/** Photo mounted on a cream mat with the timeline card's shallow dome. */
export function ArchPhoto({
  src,
  alt,
  aspect = "3 / 4",
  sizes,
  priority = false,
  focus = "50% 35%",
  className,
}: Props) {
  return (
    <figure
      className={[styles.frame, className].filter(Boolean).join(" ")}
      style={{ aspectRatio: aspect }}
    >
      <div className={styles.clip}>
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
    </figure>
  );
}
