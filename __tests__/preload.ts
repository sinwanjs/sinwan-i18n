import { plugin } from "bun";
import { transformJSX } from "sinwan-compiler";
import { SINWAN_COMPILER_OPTIONS } from "../scripts/sinwan-compiler-options";

// Test-only: compile fixture components with the real Sinwan compiler, as the
// Bun plugin does in an app, so the tests see what an app's JSX does.
plugin({
  name: "sinwan-i18n-test-transform",
  setup(build) {
    build.onLoad({ filter: /\.tsx$/ }, async (args) => {
      const code = await Bun.file(args.path).text();
      return { contents: transformJSX(code, args.path, SINWAN_COMPILER_OPTIONS).code, loader: "tsx" };
    });
  },
});
