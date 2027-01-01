const rawUrl = process.env.EXPO_PUBLIC_API_URL?.trim();

if (!rawUrl) {
    throw new Error('Missing EXPO_PUBLIC_API_URL in mobile/.env');
}

export const API_URL = rawUrl.replace(/\/+$/, '');