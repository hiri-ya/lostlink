import { defineConfig } from "vite";

export default defineConfig({
    // Netlify serves the site from the domain root; GitHub Pages serves it
    // from /lostlink/. Netlify sets NETLIFY in CI builds and
    // NETLIFY_LOCAL in CLI builds.
    base: process.env.NETLIFY || process.env.NETLIFY_LOCAL ? "/" : "/lostlink/"
});
