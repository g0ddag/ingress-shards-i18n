import { createTheme, type Theme } from "@mui/material/styles";
import type { ColorMode } from "./colorModeStore.js";

// The same plain surfaces as the CSS custom properties in src/assets/main.css.
// Panels are solid: a blur over a moving map is drawn again for every frame.
const CHROME = {
    dark: { paper: "#161617", border: "rgba(255, 255, 255, 0.1)", textPrimary: "#f5f5f7", textSecondary: "#a1a1a8" },
    light: { paper: "#ffffff", border: "rgba(0, 0, 0, 0.08)", textPrimary: "#111112", textSecondary: "#6a6a70" },
} as const;

export function createAppTheme(mode: ColorMode): Theme {
    const tokens = CHROME[mode];

    return createTheme({
        palette: {
            mode,
            primary: { main: "#0088FF" }, // RES blue
            secondary: { main: tokens.textPrimary },
            success: { main: "#03DC03" }, // ENL green
            error: { main: "#FF0028" }, // MAC red
            warning: { main: "#FF6600" }, // NEU orange
            background: {
                default: tokens.paper,
                paper: tokens.paper,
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
                        borderRadius: 16,
                        border: `0.5px solid ${tokens.border}`,
                        boxShadow: "0 12px 32px -8px rgba(0, 0, 0, 0.35)",
                    },
                },
            },
            MuiMenuItem: {
                styleOverrides: {
                    root: { margin: "0 6px", borderRadius: 10, fontSize: 14, minHeight: 40 },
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
