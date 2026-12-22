import { t } from "../i18n";

/** The cost screen while it loads: its stage and its tables, in their own shapes, with nothing in them. */
export function CostsSkeleton() {
  return (
    <div className="sk" role="status" aria-label={t("load.working")}>
      <div className="sk-stage">
        <div className="sk-lead"><i className="sk-line w40" /><i className="sk-figure" /><i className="sk-line w70" /><i className="sk-line w50" /></div>
        <div className="sk-side">
          <div className="sk-stats"><i className="sk-line" /><i className="sk-line" /><i className="sk-line" /></div>
          <i className="sk-chart" />
        </div>
      </div>
      <div className="below sk-card tall"><i className="sk-line w30 big" /><i className="sk-line w90" /><i className="sk-line w90" /><i className="sk-line w90" /><i className="sk-line w70" /></div>
      <div className="below sk-card tall"><i className="sk-line w30 big" /><i className="sk-line w90" /><i className="sk-line w90" /><i className="sk-line w90" /><i className="sk-line w50" /></div>
    </div>
  );
}
