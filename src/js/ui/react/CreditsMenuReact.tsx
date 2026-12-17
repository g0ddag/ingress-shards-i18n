import React from "react";
import GitHubIcon from "@mui/icons-material/GitHub";
import { REPO_URL } from "../../constants.js";
import { t } from "../../i18n/index.js";

export function CreditsMenuReact(): React.JSX.Element {
    const label = t('credits.view_source');
    return (
        <a className="map-button" href={REPO_URL} target="_blank" rel="noreferrer" aria-label={label} title={label}>
            <GitHubIcon />
        </a>
    );
}
