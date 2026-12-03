import { vi } from "vitest";
import type { withMetadata as WithMetadataType } from "./decorator-moduler-metadata";

describe("withMetadata", () => {
    const originalEnv = process.env;
    let withMetadata: typeof WithMetadataType;

    beforeEach(async () => {
        process.env = { ...originalEnv };
        delete process.env.NAIS_APP_NAME;
        delete process.env.NAIS_NAMESPACE;
        delete process.env.NEXT_PHASE;
        delete process.env.GITHUB_REPOSITORY;
        delete process.env.npm_package_name;

        // Reset the module registry so the module-level "has warned already"
        // flag doesn't leak between tests.
        vi.resetModules();
        ({ withMetadata } = await import("./decorator-moduler-metadata"));
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        process.env = originalEnv;
    });

    test("SSR: concatenates NAIS_APP_NAME and NAIS_NAMESPACE into teamName", () => {
        process.env.NAIS_APP_NAME = "jabberwock";
        process.env.NAIS_NAMESPACE = "navno";

        const params = withMetadata(undefined, "ssr");

        expect(params.teamName).toBe("jabberwock.navno");
    });

    test("SSR: falls back to the explicit teamName prop when NAIS_APP_NAME is missing", () => {
        const params = withMetadata({ teamName: "jabberwock.navno" }, "ssr");

        expect(params.teamName).toBe("jabberwock.navno");
        expect(console.warn).toHaveBeenCalled();
    });

    test("SSR: omits teamName and warns when neither NAIS_APP_NAME nor a prop is available", () => {
        const params = withMetadata(undefined, "ssr");

        expect(params.teamName).toBeUndefined();
        expect(console.warn).toHaveBeenCalled();
    });

    test("SSR: NAIS_APP_NAME takes precedence over an explicit teamName prop", () => {
        process.env.NAIS_APP_NAME = "fra-env";
        process.env.NAIS_NAMESPACE = "navno";

        const params = withMetadata({ teamName: "fra-prop.navno" }, "ssr");

        expect(params.teamName).toBe("fra-env.navno");
    });

    test("SSR: warns and falls back to the teamName prop when NAIS_NAMESPACE is missing", () => {
        process.env.NAIS_APP_NAME = "nav-dekoratoren";

        const params = withMetadata({ teamName: "fra-prop.navno" }, "ssr");

        expect(params.teamName).toBe("fra-prop.navno");
        expect(console.warn).toHaveBeenCalled();
    });

    test.each([
        "min-app",
        "Min-App.navno",
        "min_app.navno",
        ".navno",
        "min-app.",
        "min..app",
        "min app.navno",
        "min/app.navno",
    ])(
        "SSR: omits invalid explicit teamName %s and warns in the app",
        (teamName) => {
            const params = withMetadata({ teamName, language: "nb" }, "ssr");

            expect(params).not.toHaveProperty("teamName");
            expect(params.language).toBe("nb");
            expect(console.warn).toHaveBeenCalledWith(
                expect.stringContaining("teamName har ugyldig format"),
            );
        },
    );

    test("SSR: omits an invalid teamName derived from NAIS variables and warns once", () => {
        process.env.NAIS_APP_NAME = "Min_App";
        process.env.NAIS_NAMESPACE = "navno";

        const params = withMetadata(undefined, "ssr");
        withMetadata(undefined, "ssr");

        expect(params).not.toHaveProperty("teamName");
        expect(console.warn).toHaveBeenCalledTimes(1);
        expect(console.warn).toHaveBeenCalledWith(
            expect.stringContaining("teamName har ugyldig format"),
        );
    });

    test("SSR: warns and uses the explicit teamName when process is undefined", () => {
        vi.stubGlobal("process", undefined);

        const params = withMetadata({ teamName: "min-app.navno" }, "ssr");

        expect(params.teamName).toBe("min-app.navno");
        expect(console.warn).toHaveBeenCalledWith(
            expect.stringContaining("NAIS_APP_NAME"),
        );
    });

    test("CSR (browser): uses the explicit teamName prop", () => {
        vi.stubGlobal("process", undefined);

        const params = withMetadata({ teamName: "jabberwock.navno" }, "csr");

        expect(params.teamName).toBe("jabberwock.navno");
    });

    test("CSR: uses only params.teamName even when NAIS variables are defined", () => {
        process.env.NAIS_APP_NAME = "fra-env";
        process.env.NAIS_NAMESPACE = "navno";

        const params = withMetadata({ teamName: "fra-prop.navno" }, "csr");

        expect(params.teamName).toBe("fra-prop.navno");
        expect(console.warn).not.toHaveBeenCalled();
    });

    test("CSR: warns once when teamName is missing even when NAIS variables are defined", () => {
        process.env.NAIS_APP_NAME = "fra-env";
        process.env.NAIS_NAMESPACE = "navno";

        const params = withMetadata(undefined, "csr");
        withMetadata(undefined, "csr");

        expect(params).not.toHaveProperty("teamName");
        expect(console.warn).toHaveBeenCalledTimes(1);
        expect(console.warn).toHaveBeenCalledWith(
            expect.stringContaining(
                'params: { teamName: "<app>.<namespace>" }',
            ),
        );
    });

    test("CSR (browser): omits an invalid teamName and warns once", () => {
        vi.stubGlobal("process", undefined);

        const params = withMetadata({ teamName: "Min App.navno" }, "csr");
        withMetadata({ teamName: "Min App.navno" }, "csr");

        expect(params).not.toHaveProperty("teamName");
        expect(console.warn).toHaveBeenCalledTimes(1);
        expect(console.warn).toHaveBeenCalledWith(
            expect.stringContaining("teamName har ugyldig format"),
        );
    });

    test("CSR (browser): omits teamName and warns when no prop is provided", () => {
        vi.stubGlobal("process", undefined);

        const params = withMetadata(undefined, "csr");

        expect(params.teamName).toBeUndefined();
        expect(console.warn).toHaveBeenCalledWith(
            expect.stringContaining(
                'params: { teamName: "<app>.<namespace>" }',
            ),
        );
    });

    test("SSR during next build: flags the request and warns once about static generation", () => {
        process.env.NEXT_PHASE = "phase-production-build";

        const params = withMetadata({ teamName: "min-app.navno" }, "ssr");
        withMetadata(undefined, "ssr");

        expect(params.decoratorModulerBuildTime).toBe(true);
        expect(params.teamName).toBe("min-app.navno");
        expect(console.warn).toHaveBeenCalledTimes(1);
        expect(console.warn).toHaveBeenCalledWith(
            expect.stringContaining("Dekoratøren hentes under next build"),
        );
    });

    test("SSR during next build: identifies the app from GITHUB_REPOSITORY before the package name", () => {
        process.env.NEXT_PHASE = "phase-production-build";
        process.env.GITHUB_REPOSITORY = "navikt/min-app";
        process.env.npm_package_name = "@navikt/min-app-frontend";

        const params = withMetadata(undefined, "ssr");

        expect(params.decoratorModulerBuildApp).toBe("navikt/min-app");
    });

    test("SSR during next build: falls back to the package name", () => {
        process.env.NEXT_PHASE = "phase-production-build";
        process.env.npm_package_name = "@navikt/min-app-frontend";

        const params = withMetadata(undefined, "ssr");

        expect(params.decoratorModulerBuildApp).toBe(
            "@navikt/min-app-frontend",
        );
    });

    test("SSR during next build: omits invalid app identifiers", () => {
        process.env.NEXT_PHASE = "phase-production-build";
        process.env.npm_package_name = "min app?";

        const params = withMetadata(undefined, "ssr");

        expect(params).not.toHaveProperty("decoratorModulerBuildApp");
    });

    test("SSR at runtime: does not flag the request", () => {
        process.env.NEXT_PHASE = "phase-production-server";

        process.env.GITHUB_REPOSITORY = "navikt/min-app";

        const params = withMetadata(undefined, "ssr");

        expect(params).not.toHaveProperty("decoratorModulerBuildTime");
        expect(params).not.toHaveProperty("decoratorModulerBuildApp");
        expect(console.warn).not.toHaveBeenCalledWith(
            expect.stringContaining("next build"),
        );
    });

    test("CSR during next build: does not flag the request", () => {
        process.env.NEXT_PHASE = "phase-production-build";

        const params = withMetadata({ teamName: "min-app.navno" }, "csr");

        expect(params).not.toHaveProperty("decoratorModulerBuildTime");
    });
});
