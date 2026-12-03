import Image from "next/image";
import styles from "../WhyItMatters.module.css";

export default function WhyItMattersEs() {
  return (
    <section className={styles.section}>
      <div className="wrap">
        <div className={styles.grid}>
          <div className={styles.content}>
            <div className={styles.eyebrow}>Por Que Importa</div>
            <h2 className={styles.heading}>
              Los ninos tienen mas estres que nunca. Les damos{" "}
              <span className={styles.highlight}>herramientas para toda la vida.</span>
            </h2>
            <p className={styles.description}>
              Los ninos necesitan formas de manejar el estres, sentirse seguros de si mismos y entender como su cuerpo, emociones y aprendizaje estan conectados. Eso es el nino completo, y para eso esta hecho este programa.
            </p>
          </div>

          <div className={styles.quoteCard}>
            <svg className={styles.quoteIcon} viewBox="0 0 40 32" fill="currentColor">
              <path d="M0 20.8C0 12.267 5.6 5.067 16.8 0l2.8 4.8C10.133 9.067 7.2 13.867 8 18.4c.8-.267 1.733-.4 2.8-.4 4.8 0 8 3.2 8 7.2s-3.467 6.8-8 6.8C4.267 32 0 27.467 0 20.8zm21.6 0C21.6 12.267 27.2 5.067 38.4 0l2.8 4.8c-9.467 4.267-12.4 9.067-11.6 13.6.8-.267 1.733-.4 2.8-.4 4.8 0 8 3.2 8 7.2s-3.467 6.8-8 6.8c-6.533 0-10.8-4.533-10.8-11.2z"/>
            </svg>
            <p className={styles.quoteText}>
              Cuando le pregunte a un grupo de ninos de 3ro a 5to grado si alguna vez se habian sentido ansiosos, casi todas las manos se levantaron. Eso me rompio el corazon, pero tambien me dio una mision.
            </p>
            <div className={styles.author}>
              <div className={styles.authorPhoto}>
                <Image
                  src="/Images/destiny.png"
                  alt="Destiny Owen"
                  width={48}
                  height={48}
                />
              </div>
              <div>
                <div className={styles.authorName}>Destiny Owen</div>
                <div className={styles.authorTitle}>Fundadora, Shape Your Destiny</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
