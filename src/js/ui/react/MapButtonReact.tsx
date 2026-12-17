import React, { type ButtonHTMLAttributes, type ReactNode } from "react";

interface MapButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
    label: string;
    pressed?: boolean;
    children: ReactNode;
}

/** A round icon button on a plain ground; its label is the tooltip and the accessible name */
export function MapButton({ label, pressed, children, ...rest }: MapButtonProps): React.JSX.Element {
    return (
        <button type="button" className="map-button" aria-label={label} title={label} aria-pressed={pressed} {...rest}>
            {children}
        </button>
    );
}
