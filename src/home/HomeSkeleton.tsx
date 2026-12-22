import { t } from "../i18n";

/** The home page while it loads: the stage and the cards it will draw, in their own shapes, with nothing in them. */
export function HomeSkeleton() {
  return (
    <div className="sk" role="status" aria-label={t("load.working")}>
      <div className="sk-stage">
        <div className="sk-lead"><i className="sk-line w40" /><i className="sk-figure" /><i className="sk-line w70" /><i className="sk-line w50" /></div>
        <div className="sk-side">
          <div className="sk-stats"><i className="sk-line" /><i className="sk-line" /><i className="sk-line" /></div>
          <i className="sk-chart" />
        </div>
      </div>
      <div className="two">
        <div className="wide sk-card tall"><i className="sk-line w30 big" /><i className="sk-line w80" /><i className="sk-line w60" /><i className="sk-block" /><i className="sk-line w70" /><i className="sk-line w50" /></div>
        <div className="narrow stack">
          <div className="sk-card"><i className="sk-line w40 big" /><i className="sk-line w90" /><i className="sk-line w90" /></div>
          <div className="sk-card"><i className="sk-line w30 big" /><i className="sk-line w90" /><i className="sk-line w90" /><i className="sk-line w90" /></div>
        </div>
      </div>
    </div>
  );
}
