import { createTheme, type Theme } from "@mui/material/styles";
import type { ColorMode } from "./colorModeStore.js";

// Palette values mirror the CSS custom properties in src/assets/main.css
// (Photon-inspired OLED dark surfaces + crisp light counterpart) so the React
// chrome and the map chrome read as one system in either color mode.
const PHOTON_CHROME = {
    dark: {
        bg: "rgba(16, 16, 16, 0.90)",
        border: "#262626",
        shadow: "0 12px 32px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.06)",
        default: "#000000",
        textPrimary: "#ffffff",
        textSecondary: "rgba(255, 255, 255, 0.72)",
    },
    light: {
        bg: "rgba(255, 255, 255, 0.92)",
        border: "#e5e5e5",
        shadow: "0 10px 28px rgba(0, 0, 0, 0.10), 0 1px 2px rgba(0, 0, 0, 0.06)",
        default: "#f5f5f7",
        textPrimary: "#000000",
        textSecondary: "rgba(0, 0, 0, 0.70)",
    },
} as const;

export function createAppTheme(mode: ColorMode): Theme {
    const tokens = PHOTON_CHROME[mode];

    return createTheme({
        palette: {
            mode,
            primary: { main: "#0088FF" }, // RES blue
            secondary: { main: mode === "dark" ? "#ffffff" : "#000000" },
            success: { main: "#03DC03" }, // ENL green
            error: { main: "#FF0028" }, // MAC red
            warning: { main: "#FF6600" }, // NEU orange
            background: {
                default: tokens.default,
                paper: tokens.bg,
            },
            text: {
                primary: tokens.textPrimary,
                secondary: tokens.textSecondary,
            },
        },
        shape: {
            borderRadius: 12,
        },
        typography: {
            fontFamily: '"Inter", -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", system-ui, sans-serif',
            button: {
                textTransform: "none",
            },
        },
        components: {
            MuiPaper: {
                styleOverrides: {
                    root: {
                        backgroundImage: "none",
                        backdropFilter: "blur(16px) saturate(1.15)",
                        WebkitBackdropFilter: "blur(16px) saturate(1.15)",
                        border: `1px solid ${tokens.border}`,
                        boxShadow: tokens.shadow,
                    },
                },
            },
            MuiMenu: {
                defaultProps: {
                    slotProps: {
                        paper: { elevation: 0 },
                    },
                },
            },
        },
    });
}
