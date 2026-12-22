import { ReactNode } from 'react';
import styles from './PlayerControls.module.css';

interface PlayerControlsProps {
    visible: boolean;
    isPlaying: boolean;
    isLoading: boolean;
    title: string | null;
    views: string | null;
    date: string | null;
    volume: number;
    hasVideo: boolean;
    hasPrevious: boolean;
    onPrevious: () => void;
    onRewind: () => void;
    onPlayPause: () => void;
    onFastForward: () => void;
    onNext: () => void;
    onVolumeChange: (volume: number) => void;
    onShare: () => void;
    onActivity: () => void; // called when a control is used or gets focus, to keep the controls on screen
}

interface ControlButtonProps {
    label: string;
    disabled: boolean;
    onClick: () => void;
    children: ReactNode;
}

function ControlButton({ label, disabled, onClick, children }: ControlButtonProps) {
    return (
        <button className={styles.controlButton} aria-label={label} title={label} disabled={disabled} onClick={onClick}>
            <svg viewBox="0 0 48 32" fill="currentColor" aria-hidden="true">
                {children}
            </svg>
        </button>
    );
}

/** The iOS 4 video player interface: status bar, title bar, and the button panel. */
export default function PlayerControls(props: PlayerControlsProps) {
    return (
        <div
            className={`${styles.controls} ${props.visible ? '' : styles.hidden}`}
            onFocus={props.onActivity}
            onClick={props.onActivity}
        >
            <div className={styles.statusBar}>
                <div className={styles.carrier}>
                    <svg className={styles.signal} viewBox="0 0 20 12" fill="currentColor" aria-hidden="true">
                        <path d="M0 9h3v3H0zM4.2 7.5h3V12h-3zM8.4 5.5h3V12h-3zM12.6 3h3v9h-3zM16.8 0h3v12h-3z" />
                    </svg>
                    <h1>years.today</h1>
                    <svg className={styles.wifi} viewBox="0 0 18 13" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                        <path d="M1 4.8a11.5 11.5 0 0 1 16 0M3.9 8a7.4 7.4 0 0 1 10.2 0" />
                        <path d="M9 12.6 6.3 9.9a3.9 3.9 0 0 1 5.4 0z" fill="currentColor" stroke="none" />
                    </svg>
                </div>
                <div>{props.date}</div>
                <svg className={styles.battery} viewBox="0 0 26 12" aria-hidden="true">
                    <rect x="0.75" y="0.75" width="21.5" height="10.5" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                    <path d="M2.8 2.8h17.4v6.4H2.8zM23.4 3.8H25v4.4h-1.6z" fill="currentColor" />
                </svg>
            </div>

            <div className={styles.titleBar}>
                <button className={styles.shareButton} disabled={!props.hasVideo} onClick={props.onShare}>
                    Share
                </button>
                <h2 className={styles.title} aria-live="polite">
                    {props.isLoading ? 'Loading...' : props.title}
                    {props.isLoading && <span className={styles.spinner} />}
                </h2>
                <div className={styles.views}>{props.views}</div>
            </div>

            <div className={styles.panel}>
                <div className={styles.buttons}>
                    <ControlButton label="Previous" disabled={!props.hasPrevious} onClick={props.onPrevious}>
                        <path d="M7 6h3.5v20H7zM25 6v20L11 16zM40 6v20L26 16z" />
                    </ControlButton>
                    <ControlButton label="Rewind 10 seconds" disabled={!props.hasVideo} onClick={props.onRewind}>
                        <path d="M23 6v20L8 16zM39 6v20L24 16z" />
                    </ControlButton>
                    <ControlButton label={props.isPlaying ? 'Pause' : 'Play'} disabled={!props.hasVideo} onClick={props.onPlayPause}>
                        {props.isPlaying ? <path d="M15 4h6.5v24H15zM26.5 4H33v24h-6.5z" /> : <path d="M13 3.5v25L37 16z" />}
                    </ControlButton>
                    <ControlButton label="Fast forward 10 seconds" disabled={!props.hasVideo} onClick={props.onFastForward}>
                        <path d="M9 6v20l15-10zM25 6v20l15-10z" />
                    </ControlButton>
                    <ControlButton label="Next (random)" disabled={!props.hasVideo} onClick={props.onNext}>
                        <path d="M8 6v20l14-10zM23 6v20l14-10zM37.5 6H41v20h-3.5z" />
                    </ControlButton>
                </div>
                <input
                    className={styles.volume}
                    type="range"
                    aria-label="Volume"
                    min={0}
                    max={100}
                    step={5}
                    value={props.volume}
                    style={{ '--level': props.volume / 100 } as React.CSSProperties}
                    onChange={(e) => props.onVolumeChange(Number(e.target.value))}
                    onPointerUp={(e) => e.currentTarget.blur()} // gives the arrow keys back to the page
                />
            </div>
        </div>
    );
}
