import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import BottomSheet from "../components/BottomSheet";
import { REPORT_REASONS, submitReport } from "../api/reports";

/**
 * "Report puzzle" after a round: a small link that opens a sheet with a
 * reason and an optional note. `context` names the round (see
 * submitReport); the app never knows the puzzle's id. The sheet is
 * rendered at the page root: the answer card it sits in is animated.
 */
export default function ReportPuzzle({ context, send = submitReport }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [state, setState] = useState({ status: "idle", error: null });
  const opener = useRef(null);

  if (!context) return null;

  const submit = async (event) => {
    event.preventDefault();
    setState({ status: "sending", error: null });
    try {
      const { alreadyReported } = await send(context, reason, note);
      setState({ status: alreadyReported ? "already" : "sent", error: null });
    } catch (err) {
      setState({
        status: "idle",
        error: err?.message ?? "Could not send the report.",
      });
    }
  };

  const done = state.status === "sent" || state.status === "already";

  return (
    <>
      <button
        ref={opener}
        type="button"
        className="link-btn report-btn"
        onClick={() => setOpen(true)}
        disabled={done}
      >
        <span aria-hidden="true">⚑ </span>
        {done ? "Reported. Thanks!" : "Report puzzle"}
      </button>
      {open &&
        createPortal(
          <BottomSheet
            open={open}
            onClose={() => setOpen(false)}
            title="Report this puzzle"
          >
            {done ? (
              <div className="report-done" role="status">
                <p>
                  {state.status === "already"
                    ? "You already reported this puzzle. We’ll take a look."
                    : "Thanks! We’ll take a look."}
                </p>
                <button
                  type="button"
                  className="btn btn--green btn--block"
                  onClick={() => setOpen(false)}
                >
                  Done
                </button>
              </div>
            ) : (
              <form className="report-form" onSubmit={submit}>
                <fieldset>
                  <legend>What&apos;s wrong?</legend>
                  {REPORT_REASONS.map((r) => (
                    <label key={r.value} className="report-form__reason">
                      <input
                        type="radio"
                        name="reason"
                        value={r.value}
                        checked={reason === r.value}
                        onChange={() => setReason(r.value)}
                      />
                      {r.label}
                    </label>
                  ))}
                </fieldset>
                <label className="field">
                  <span>Anything else? (optional)</span>
                  <textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={200}
                    rows={2}
                  />
                </label>
                {state.error && (
                  <p className="form-error" role="alert">
                    {state.error}
                  </p>
                )}
                <button
                  type="submit"
                  className="btn btn--pink btn--block"
                  disabled={!reason || state.status === "sending"}
                >
                  {state.status === "sending" ? "Sending…" : "Send report"}
                </button>
              </form>
            )}
          </BottomSheet>,
          document.body,
        )}
    </>
  );
}
