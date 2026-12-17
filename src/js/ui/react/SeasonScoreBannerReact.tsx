import React, { useSyncExternalStore } from "react";
import { t } from "../../i18n/index.js";
import { getSeasonScoreSnapshot, subscribeSeasonScore } from "./seasonScoreStore.js";
import enlightenedLogoUrl from "../../../images/faction-enlightened.svg";
import resistanceLogoUrl from "../../../images/faction-resistance.svg";

export function SeasonScoreBannerReact(): React.JSX.Element | null {
    const state = useSyncExternalStore(subscribeSeasonScore, getSeasonScoreSnapshot);
    if (!state) return null;

    return (
        <a
            className="season-score-banner map-ground"
            href={state.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${state.seriesName} ${t('score.current_score')} (${t('score.official_results')})`}
            title={t('score.official_results')}
        >
            <div className="season-score-heading">
                <strong>{state.seriesName}</strong>
                <span>{t('score.current_score')}</span>
            </div>
            <div className="season-score-values">
                <span className="season-score-faction faction-RES" aria-label={t('faction.resistance')}>
                    <img src={resistanceLogoUrl} alt="" />
                    <strong>{state.displayScore.scores.RES.toFixed(1)}</strong>
                </span>
                <span className="season-score-faction faction-ENL" aria-label={t('faction.enlightened')}>
                    <strong>{state.displayScore.scores.ENL.toFixed(1)}</strong>
                    <img src={enlightenedLogoUrl} alt="" />
                </span>
            </div>
        </a>
    );
}
