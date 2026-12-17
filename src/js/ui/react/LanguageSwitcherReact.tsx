import React, { useState } from "react";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import LanguageIcon from "@mui/icons-material/Language";
import { MapButton } from "./MapButtonReact.js";
import { SUPPORTED_LOCALES, getLocale, setLocale } from "../../i18n/index.js";

const ROUTE_RESTORE_PARAM = 'ism-route';

export function LanguageSwitcherReact(): React.JSX.Element {
    const current = getLocale();
    const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);

    const selectLocale = (value: string) => {
        setAnchorEl(null);
        if (value && value !== getLocale()) {
            const currentRoute = window.location.hash || '#/';
            setLocale(value);

            const reloadUrl = new URL(window.location.href);
            reloadUrl.searchParams.set(ROUTE_RESTORE_PARAM, currentRoute);
            reloadUrl.hash = currentRoute;
            window.location.replace(reloadUrl.toString());
        }
    };

    return (
        <>
            <MapButton
                label="Language"
                aria-haspopup="menu"
                aria-expanded={Boolean(anchorEl)}
                onClick={(event) => setAnchorEl(event.currentTarget)}
            >
                <LanguageIcon />
            </MapButton>
            <Menu
                anchorEl={anchorEl}
                open={Boolean(anchorEl)}
                onClose={() => setAnchorEl(null)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            >
                {SUPPORTED_LOCALES.map((locale) => (
                    <MenuItem
                        key={locale.code}
                        selected={locale.code === current}
                        onClick={() => selectLocale(locale.code)}
                    >
                        {locale.name}
                    </MenuItem>
                ))}
            </Menu>
        </>
    );
}
