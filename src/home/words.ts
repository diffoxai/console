import { t } from "../i18n";

/** Findings by class as words, the classes there are none of left out: `1 kritik, 2 uyarı`. */
export function classes(by: { blocking: number; minor: number; suggestion: number }): string {
  return [
    by.blocking > 0 ? t("stage.class.blocking", { n: by.blocking }) : "",
    by.minor > 0 ? t("stage.class.minor", { n: by.minor }) : "",
    by.suggestion > 0 ? t("stage.class.suggestion", { n: by.suggestion }) : "",
  ].filter((words) => words !== "").join(", ");
}
