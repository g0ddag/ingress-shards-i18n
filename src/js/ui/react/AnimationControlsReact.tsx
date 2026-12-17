import React, { useState, useSyncExternalStore } from "react";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import useMediaQuery from "@mui/material/useMediaQuery";
import LinkRoundedIcon from "@mui/icons-material/LinkRounded";
import PauseRoundedIcon from "@mui/icons-material/PauseRounded";
import PlayArrowRoundedIcon from "@mui/icons-material/PlayArrowRounded";
import RepeatRoundedIcon from "@mui/icons-material/RepeatRounded";
import { t } from "../../i18n/index.js";
import { GlassButton } from "./liquid-glass/glass-button.js";
import { GlassTabs } from "./liquid-glass/glass-tabs.js";
import { MapButton } from "./MapButtonReact.js";
import {
    getAnimationControlState,
    setAnimationSpeed,
    subscribeAnimationControls,
    toggleAnimationLinkSelection,
    toggleAnimationLoop,
    toggleAnimationPlayback,
    type AnimationSpeed,
} from "./animationControlStore.js";

const SPEEDS: AnimationSpeed[] = [0.5, 1, 2, 4];

function SpeedMenu({ speed, label }: { speed: AnimationSpeed; label: string }): React.JSX.Element {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    return (
        <>
            <MapButton label={label} aria-haspopup="menu" aria-expanded={Boolean(anchor)} onClick={event => setAnchor(event.currentTarget)}>
                <span className="animation-speed-label">{speed}×</span>
            </MapButton>
            <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}>
                {SPEEDS.map(option => (
                    <MenuItem
                        key={option}
                        selected={option === speed}
                        onClick={() => {
                            setAnimationSpeed(option);
                            setAnchor(null);
                        }}
                    >
                        {option}×
                    </MenuItem>
                ))}
            </Menu>
        </>
    );
}

/** Play, speed, loop and link filter, in one bar like the controls of a video */
export function AnimationControlsReact(): React.JSX.Element | null {
    const state = useSyncExternalStore(subscribeAnimationControls, getAnimationControlState);
    const narrow = useMediaQuery('(max-width: 600px)');
    if (!state.available) return null;

    const isPlaying = state.playback === 'playing';
    const playbackLabel = t(isPlaying ? 'map.animation_pause' : 'map.animation_play');
    const speedLabel = t('map.animation_speed', { speed: state.speed });

    return (
        <div className="animation-controls map-ground" role="toolbar">
            <GlassButton
                size="sm"
                material="tinted"
                className="animation-play bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
                aria-label={playbackLabel}
                title={playbackLabel}
                onClick={toggleAnimationPlayback}
            >
                {isPlaying ? <PauseRoundedIcon key="pause" /> : <PlayArrowRoundedIcon key="play" />}
            </GlassButton>
            {narrow
                ? <SpeedMenu speed={state.speed} label={speedLabel} />
                : (
                    <GlassTabs
                        size="sm"
                        aria-label={speedLabel}
                        value={String(state.speed)}
                        onValueChange={value => setAnimationSpeed(Number(value) as AnimationSpeed)}
                        options={SPEEDS.map(speed => ({ value: String(speed), label: `${speed}×` }))}
                    />
                )}
            <MapButton
                label={t(state.loop ? 'map.animation_loop_disable' : 'map.animation_loop_enable')}
                pressed={state.loop}
                onClick={toggleAnimationLoop}
            >
                <RepeatRoundedIcon />
            </MapButton>
            <MapButton
                label={t(state.linkSelectionEnabled ? 'map.animation_all_links' : 'map.animation_select_link')}
                pressed={state.linkSelectionEnabled}
                onClick={toggleAnimationLinkSelection}
            >
                <LinkRoundedIcon />
            </MapButton>
        </div>
    );
}
