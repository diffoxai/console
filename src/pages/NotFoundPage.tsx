import { Link } from "react-router";
import { t } from "../i18n";

export function NotFoundPage() {
  return (
    <main className="door">
      <div className="door-card">
        <h1>{t("notFound.title")}</h1>
        <Link className="button" to="/">{t("notFound.back")}</Link>
      </div>
    </main>
  );
}
