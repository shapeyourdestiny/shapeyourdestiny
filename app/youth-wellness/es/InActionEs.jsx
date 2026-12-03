import Image from "next/image";
import styles from "../InAction.module.css";

export default function InActionEs() {
  return (
    <section className={styles.section}>
      <div className="wrap">
        <div className={styles.head}>
          <div className={styles.eyebrow}>En Accion</div>
          <h2 className={styles.heading}>Vea como es una clase</h2>
        </div>

        <div className={styles.mosaic}>
          <div className={`${styles.photo} ${styles.tall}`}>
            <Image
              src="/Images/home/yoga_gym.webp"
              alt=""
              width={560}
              height={700}
              style={{ objectFit: "cover", width: "100%", height: "100%" }}
            />
          </div>

          <div className={styles.rightGrid}>
            <div className={styles.photo}>
              <Image
                src="/Images/wellness/partner-pose.webp"
                alt=""
                width={280}
                height={280}
              />
            </div>
            <div className={styles.photo}>
              <Image
                src="/Images/home/yoga_room.webp"
                alt=""
                width={280}
                height={280}
              />
            </div>
            <div className={styles.photo}>
              <Image
                src="/Images/wellness/gym-stretch.webp"
                alt=""
                width={280}
                height={280}
              />
            </div>
            <div className={styles.photo}>
              <Image
                src="/Images/home/yoga_circle.webp"
                alt=""
                width={280}
                height={280}
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
