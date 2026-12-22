import { ReactNode } from 'react';
import styles from './IPhoneFrame.module.css';

/**
 * An iPhone 4 lying on its side. The children fill the screen.
 * On small windows only the screen is shown, using CSS alone, so that resizing
 * or rotating never remounts the YouTube player inside it.
 */
export default function IPhoneFrame({ children }: { children: ReactNode }) {
    return (
        <div className={styles.phone}>
            <div className={styles.powerButton} />
            <div className={styles.steelBand} />
            <div className={styles.glass}>
                <div className={styles.homeButton} />
                <div className={styles.speaker} />
                <div className={styles.camera} />
            </div>
            <div className={styles.screen}>{children}</div>
            <div className={styles.glare} />
        </div>
    );
}
