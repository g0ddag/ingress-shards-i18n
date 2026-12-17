import React, { useSyncExternalStore } from "react";
import LightModeOutlinedIcon from "@mui/icons-material/LightModeOutlined";
import DarkModeOutlinedIcon from "@mui/icons-material/DarkModeOutlined";
import { getColorMode, subscribeColorMode, toggleColorMode } from "./colorModeStore.js";
import { t } from "../../i18n/index.js";
import { MapButton } from "./MapButtonReact.js";

export function ThemeToggleReact(): React.JSX.Element {
    const mode = useSyncExternalStore(subscribeColorMode, getColorMode);
    return (
        <MapButton label={t('theme.toggle')} onClick={toggleColorMode}>
            {mode === 'dark' ? <LightModeOutlinedIcon /> : <DarkModeOutlinedIcon />}
        </MapButton>
    );
}
