'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation'; // Import necessary hooks
import YouTube, { YouTubePlayer, YouTubeEvent } from 'react-youtube';
import copy from 'copy-to-clipboard';
import { Video } from './index';
import IPhoneFrame from './IPhoneFrame';
import PlayerControls from './PlayerControls';

// Base URL of the backend API, set in .env locally and in the Vercel project settings
const API_URL = process.env.NEXT_PUBLIC_API_URL;

// How long the controls stay on screen while a video plays and nothing is touched
const CONTROLS_TIMEOUT_MS = 1000;

// Look up one video, or return null if the API does not have it or cannot be reached
async function fetchVideoById(videoId: string): Promise<Video | null> {
    try {
        const response = await fetch(`${API_URL}/api/videos/${encodeURIComponent(videoId)}`);
        if (!response.ok) return null;
        const { videos } = await response.json();
        return videos[0];
    } catch (error) {
        console.error('Error fetching the linked video:', error);
        return null;
    }
}

export default function VideoSection() {
    const [remainingVideos, setRemainingVideos] = useState<Video[]>([]);
    const [currentVideo, setCurrentVideo] = useState<Video | null>(null);
    const [backStack, setBackStack] = useState<Video[]>([]);
    const [fwdStack, setFwdStack] = useState<Video[]>([]);
    const [isPlaying, setIsPlaying] = useState(false);
    const [loading, setLoading] = useState(true);
    const [isBuffering, setIsBuffering] = useState(false);
    const [controlsActive, setControlsActive] = useState(true);
    const hideControlsTimer = useRef<number | undefined>(undefined);

    const router = useRouter();
    const searchParams = useSearchParams();

    const [player, setPlayer] = useState< YouTubePlayer >(null);
    const [volume, setVolume] = useState(10);

    // The iframe is created once with the first video. Changing the videoId prop later would make
    // react-youtube rebuild the iframe, which flashes YouTube's play button on every skip.
    const [initialVideoId, setInitialVideoId] = useState('');
    if (currentVideo && !initialVideoId) {
        setInitialVideoId(currentVideo.id);
    }

    // Later videos are loaded into the existing iframe
    useEffect(() => {
        if (player && currentVideo && isPlaying) {
            player.loadVideoById(currentVideo.id);
        }
        // isPlaying is left out on purpose, so that pausing and resuming does not reload the video
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [player, currentVideo]);

    useEffect(() => {
        const fetchVideos = async () => {
            try {
                // A linked video is often missing from the random batch below, so it is
                // requested by id at the same time
                const videoIdParam = searchParams.get('videoId');
                const linkedVideoRequest = videoIdParam ? fetchVideoById(videoIdParam) : null;

                // Update the URL to your actual endpoint
                const response = await fetch(`${API_URL}/api/videos/today`);
                let { videos } = await response.json();

                // 2) If empty, fallback to archive
                if (!videos || videos.length === 0) {
                    console.log('No videos in today\'s list; fetching from archive...');
                    const archiveResponse = await fetch(`${API_URL}/api/videos/archive`);
                    const { videos: archiveVideos } = await archiveResponse.json();

                    if (!archiveVideos || archiveVideos.length === 0) {
                        console.log('No videos found in either today or archive.');
                        setLoading(false);
                        return;
                    } else {
                        videos = archiveVideos;
                    }
                }

                setRemainingVideos(videos);

                if (videoIdParam) {
                    // If a videoId is present in the URL, find that video
                    const videoInBatch = videos.find((video: { id: string; }) => video.id === videoIdParam);
                    const initialVideo = videoInBatch ?? await linkedVideoRequest;
                    if (initialVideo) {
                        setCurrentVideo(initialVideo);
                        setBackStack([]);
                        setRemainingVideos(videos.filter((video: { id: string; }) => video.id !== videoIdParam));
                    } else {
                        // If not found, create a fallback Video object
                        const fallbackVideo: Video = {
                            author: 'Unknown Author',
                            description: 'This video is not available in today\'s list.',
                            link: `https://www.youtube-nocookie.com/watch?v=${videoIdParam}`,
                            id: videoIdParam,
                            title: 'Unknown Video',
                            datePublished: 'Unknown Date',
                            viewCount: '-1'
                        };
                        setCurrentVideo(fallbackVideo);
                    }
                    return;
                }

                // If no videoId param, select a random video
                if (videos.length > 0) {
                    await moveToNextVideo({
                        skipBackStack: true, // we’re picking the *first* video at load
                        allVideos: videos
                    });
                }
            } catch (error) {
                console.error('Error fetching videos:', error);
            } finally {
                setLoading(false);
            }
        };

        fetchVideos();
    }, []);
    // potential bug: https://chatgpt.com/share/676e5c6f-0798-8001-86ae-16f74bd7a128

    // Bring the controls back, and hide them again after a quiet moment
    const showControls = () => {
        setControlsActive(true);
        window.clearTimeout(hideControlsTimer.current);
        hideControlsTimer.current = window.setTimeout(() => setControlsActive(false), CONTROLS_TIMEOUT_MS);
    };

    //Key Controls
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!player) return;
            // A focused volume slider handles the arrow keys itself
            if (e.target instanceof HTMLInputElement) return;

            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault();
                showControls();
            }
            
            if (e.key === 'ArrowUp') {
                // Increase volume by 10
                const currentVolume = player.getVolume();
                const newVolume = Math.min(currentVolume + 10, 100);
                player.setVolume(newVolume);
                setVolume(newVolume);
            } else if (e.key === 'ArrowDown') {
                // Decrease volume by 10
                const currentVolume = player.getVolume();
                const newVolume = Math.max(currentVolume - 10, 0);
                player.setVolume(newVolume);
                setVolume(newVolume);
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                handlePreviousVideo();
            } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                moveToNextVideo();
            }
        };
    
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
        };
    }); // no dependency list, so the handler always sees the current queue

    const getNumberFromTitle = (title: string ): string | null => {
        const match = title.match(/\d{4}/);
        return match ? match[0] : null;
    }
    const checkViews = (count: string): string | null => count === '-1' ? null : count;

    const formatDate = (dateString: string): string | null => {
        const date = new Date(dateString);
        
        if (isNaN(date.getTime())) {
            return null;
        }
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
                        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        
        const day = date.getUTCDate(); // 1 - 31
        const month = months[date.getUTCMonth()]; // 0 - 11
        const year = date.getUTCFullYear();
        
        return `${day} ${month} ${year}`;
    }


    async function moveToNextVideo(options?: {
        skipBackStack?: boolean; // for the very first random selection
        allVideos?: Video[];     // only needed if you're loading from the entire array
    }) {

        console.log("remaining ", remainingVideos);
        console.log("fwd ", fwdStack);
        console.log("back ", backStack);

        // 1) If no currentVideo is set, it’s the first time
        //    (or you explicitly want to skip backStack), so we skip the push
        const shouldSkipBackStack = options?.skipBackStack || !currentVideo;

        // 2) If forwardStack has something in it, use that
        if (fwdStack.length > 0) {
            if (!shouldSkipBackStack && currentVideo) {
                setBackStack((prev) => [...prev, currentVideo]);
            }
            const nextVideo = fwdStack[fwdStack.length - 1];
            setFwdStack((prev) => prev.slice(0, prev.length - 1));
            setCurrentVideo(nextVideo);
            setIsPlaying(true);
            setIsBuffering(true);
            router.replace(`?videoId=${nextVideo.id}`);
            return;
        }

        // 3) Otherwise, pick a random from `remainingVideos`.
        let pool = options?.allVideos ?? remainingVideos;

        // 4) If pool is empty, fetch from archive:
        if (pool.length === 0) {
            try {
                const response = await fetch(`${API_URL}/api/videos/archive`);
                const data = await response.json();

                if (!data || !data.videos || data.videos.length === 0) {
                    alert('No archived videos found!');
                    return; // Or handle differently
                }

                // We now have some new archived videos
                setRemainingVideos(data.videos);
                pool = data.videos; // update the local variable so we pick from it below
            } catch (err) {
                console.error('Error fetching from archive:', err);
                alert('Failed to fetch archive videos.');
                return;
            }
        }

        // Optionally push the *old* currentVideo onto backStack, unless we skip
        if (!shouldSkipBackStack && currentVideo) {
            setBackStack((prev) => [...prev, currentVideo]);
        }

        // Pick a random from the pool
        const randomIndex = Math.floor(Math.random() * pool.length);
        const selectedVideo = pool[randomIndex];

        setCurrentVideo(selectedVideo);
        setRemainingVideos((prev) => prev.filter((_, i) => i !== randomIndex));
        setFwdStack([]); // clear forwardStack because we have branched
        if (shouldSkipBackStack) { 
            setIsPlaying(false) 
        } else { 
            setIsPlaying(true)
            setIsBuffering(true)
        }
        router.replace(`?videoId=${selectedVideo.id}`);
    }

    function handlePreviousVideo() {
        // If there’s nothing in backStack, we can’t go “back”
        if (backStack.length === 0 || !currentVideo) return;
      
        // 1) Push currentVideo onto the forwardStack
        setFwdStack((prev) => [...prev, currentVideo]);
      
        // 2) Pop from backStack to become the new current
        const prevVideo = backStack[backStack.length - 1];
        setBackStack((prev) => prev.slice(0, prev.length - 1));
      
        // 3) Set as current
        setCurrentVideo(prevVideo);
        setIsPlaying(true);
        setIsBuffering(true);
        router.replace(`?videoId=${prevVideo.id}`);
      }


    const handlePausePlay = () => {
        if (player) {
            if (isPlaying) {
                player.pauseVideo();
            } else {
                player.playVideo();
            }
        }
        setIsPlaying(!isPlaying);
        showControls();
    };

    // On touch screens there is no pointer to move, so the first tap only brings the controls back
    const handleScreenClick = () => {
        if (!currentVideo) return;

        const isTouchScreen = window.matchMedia('(hover: none)').matches;
        if (isTouchScreen && !controlsVisible) {
            showControls();
            return;
        }
        handlePausePlay();
    };

    const handleVolumeChange = (newVolume: number) => {
        setVolume(newVolume);
        if (player) {
            player.setVolume(newVolume);
        }
    };

    const handleRewind = () => {
        if (player) {
            const currentTime = player.getCurrentTime();
            // Move 10 seconds back
            player.seekTo(Math.max(currentTime - 10, 0), true);
        }
    };

    const handleFastForward = () => {
        if (player) {
          const currentTime = player.getCurrentTime();
          // Move 10 seconds ahead
          player.seekTo(currentTime + 10, true);
        }
      };

    const handleShare = () => {
        if (!currentVideo) return;

        const currentUrl = window.location.origin + window.location.pathname;
        const shareUrl = `${currentUrl}?videoId=${currentVideo.id}`;

        // Copy the URL to the clipboard
        const isCopied = copy(shareUrl);
        if (isCopied) {
            alert('Share link copied to clipboard!');
        } else {
            alert('Failed to copy the link. Please copy it manually.');
        }
    };

    const onReady = (event: YouTubeEvent ) => {
        setPlayer(event.target);
        // setIsPlaying(false);
        event.target.setVolume(volume);
        // YouTube loads captions again for every video and fires onApiChange each time
        event.target.addEventListener('onApiChange', () => {
            event.target.unloadModule('captions');
        });
    }

    const onStateChange = (event: YouTubeEvent) => {
        // YouTube player states: 0=ended, 1=playing, 2=paused, 3=buffering, 5=cued
        if (event.data === 1) {
            setIsPlaying(true);
            showControls(); // starts the countdown that hides them
        } else if (event.data === 0 || event.data === 2) {
            setIsPlaying(false);
        }

        if (event.data !== -1) {
            setIsBuffering(event.data === 3);
        }
    };

    // For example a video that was deleted from YouTube
    const onError = () => {
        setIsPlaying(false);
        setIsBuffering(false);
    };

    const opts = {
        width: '100%',
        height: '100%',
        playerVars: {
            autoplay: 0,
            controls: 0,
            rel: 0,
            modestbranding: 1,
            iv_load_policy: 3,
            playsinline: 1,
        },
    };

    const isLoading = loading || isBuffering || (currentVideo !== null && !player);
    const controlsVisible = controlsActive || !isPlaying || isLoading;

    const imgNumber = currentVideo && getNumberFromTitle(currentVideo.title);
    const views = currentVideo && checkViews(currentVideo.viewCount);
    const title = currentVideo ? imgNumber && `IMG ${imgNumber}` : 'No videos available today.';

    return (
        <div className="snap-section flex flex-col items-center justify-center min-h-screen py-8 relative bg-gray-850">
            <IPhoneFrame>
                <div
                    className="absolute inset-0 flex items-center"
                    onPointerMove={(e) => {
                        if (e.pointerType === 'mouse') showControls();
                    }}
                >
                    {/* ---------- Video Container: aspect ratio locked ---------- */}
                    <div id="player-container" className="w-full aspect-video relative overflow-hidden">
                        {currentVideo && (
                            <YouTube
                                videoId={initialVideoId}
                                opts={opts}
                                onReady={onReady}
                                onStateChange={onStateChange}
                                onError={onError}
                                className="absolute w-[300%] h-full left-[-100%]" // crops YouTube's own interface
                            />
                        )}
                    </div>

                    {/* ---------- Start screen, until the player is ready ---------- */}
                    {!player && (
                        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-neutral-500 to-black">
                            <p className="text-4xl font-bold">years.today</p>
                        </div>
                    )}

                    {/* ---------- OVERLAY: keeps clicks away from YouTube ---------- */}
                    <div className="absolute inset-0 z-10" onClick={handleScreenClick} />

                    <PlayerControls
                        visible={controlsVisible}
                        isPlaying={isPlaying}
                        isLoading={isLoading}
                        title={title}
                        views={views && `${views} ${views === '1' ? 'view' : 'views'}`}
                        date={currentVideo && formatDate(currentVideo.datePublished)}
                        volume={volume}
                        hasVideo={currentVideo !== null}
                        hasPrevious={backStack.length > 0}
                        onPrevious={handlePreviousVideo}
                        onRewind={handleRewind}
                        onPlayPause={handlePausePlay}
                        onFastForward={handleFastForward}
                        onNext={() => moveToNextVideo()}
                        onVolumeChange={handleVolumeChange}
                        onShare={handleShare}
                        onActivity={showControls}
                    />
                </div>
            </IPhoneFrame>
        </div>
    );
}
