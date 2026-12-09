# Multi-Step Dialog Standard

## Purpose

Use this standard when a create or edit task benefits from being completed in a small number of clear stages. The goal is to make a complex task easier to understand while preserving Bomach OS dialog, form, validation, and feedback patterns.

This standard builds on the [Popup and Dialog Design Standard](./popup-design-standard.md), the shared `CreationFlowStepper` and `CreationFlowActions`, and the form lifecycle in [Interaction Standards](./interaction-standards.md#form-lifecycle). It does not introduce a separate wizard framework or change a feature's backend contract.

## When to use multiple steps

Choose a multi-step dialog when the fields form distinct tasks in the user's workflow, such as:

- collecting core details before setting scope, schedule, or delivery options;
- separating a message from its audience and recipient resolution;
- collecting access or financial settings that benefit from a deliberate review before saving;
- loading later-stage choices only after an earlier decision is made;
- reducing a long form into named groups that the user can complete and revisit in order.

Keep a form on one step when its fields describe one short, coherent task and the user can scan and complete it without losing context. A long form alone is not enough reason to add steps: first group related controls in `FormSection` and use the shared dialog body's scrolling. Do not split a form just to reduce the visible field count, or make a step that contains only one trivial choice when it belongs naturally with another step.

Use the fewest meaningful steps. Two to four steps usually work well. Add a separate review step only when users benefit from seeing a summary before a consequential save, such as permissions, money, or an external send. A final send confirmation is a separate safety decision; it does not need to be represented as another editing step.

### Current reference flows

- The Company role editor in `src/modules/company/routes/roles-page.tsx` demonstrates a longer guided flow, access-aware progression, returning to completed steps, and a review stage.
- Email Marketing in `src/modules/marketing/routes/email-marketing-page.tsx` demonstrates a compact two-step dialog: write the message, then choose and preview recipients. Sending has its own confirmation dialog.
- The user has identified **Create campaign**, **Create content**, and **Create content brief** as Marketing dialogs that should move to a multi-step flow. Before implementing each, inspect its current fields, edit behavior, permissions, dependencies, and backend save contract, then name steps around the actual task. Do not copy a step count or field grouping mechanically across these different forms.

## Design and component pattern

1. **Keep the shared dialog shell.** Use `Dialog`; keep its branded gradient header, backdrop, focus behavior, scrollable body, safe-area spacing, and persistent footer. Create/edit flows use the full-screen phone layout below the shared 700px tablet breakpoint. Do not use `compactOnMobile` for a multi-field or multi-step form.
2. **Name the work, not the mechanics.** Use a concise dialog title. Let the dialog description identify the current task and stage (for example, “Step 1 of 2 · Campaign details.”). Avoid repeating the title or placing long instructions above the fields.
3. **Use the shared stepper.** Use `CreationFlowStepper` with `variant="horizontal"` for a dialog flow. Supply stable step `id`s, short `label`s, optional `title` and `detail`, and a `compactLabel` if a label needs a shorter phone form. Its current-step and progress-bar semantics are already accessible. Use `variant="responsive"` for a route-level flow that benefits from a desktop side rail; do not force that layout into a dialog.
4. **Group each stage's inputs.** Put the current step's related fields in a shared `FormSection`. Give a substantial group a concise heading and optional one-sentence explanation. Use shared controls, including `DatePickerField` and `TimePickerField`, rather than adding route-specific inputs or pasted date/time formats.
5. **Use shared footer actions.** Use `CreationFlowActions` with a clear **Back** action after the first step, **Cancel**, and one primary **Continue**, **Review**, or final save action. Keep the footer persistent while the body scrolls. At narrow widths, let the actions wrap without clipping or leaving large empty gaps.
6. **Keep the visual treatment restrained.** Retain the shared Dialog and `FormSection` surfaces, OS typography, semantic tokens, and Marketing's indigo accent where appropriate. The stepper communicates progress; do not add a second competing progress indicator, decorative cards around every field, or a large empty panel.

The reusable primitives are intentionally presentation-only. Feature code owns its step definitions, validation, field values, permissions, save mutation, and cache invalidation.

## State, validation, and save behavior

- Keep the draft in state owned above the conditional step content, or in one feature-owned TanStack Form instance. Changing steps must not recreate or clear the form values. Back navigation preserves everything already entered.
- Start at the first relevant step for a new record. For editing, prefill all steps from the loaded record and begin at the first step unless the user entered the editor from a specific supported task.
- Validate the current step before moving forward. Mark invalid controls inline and focus the first invalid field. Back navigation remains available without requiring the current step to be valid.
- Allow the user to revisit the current and previously reached steps. Disable future steps until the user has progressed through them. Pass the highest reachable index as `maxSelectableStep`; if a revisit changes a value that affects later choices, revalidate those dependent values before continuing.
- Keep lookup failures and permission blocks next to the step that needs the data. Do not let the user advance or save while required choices or permission checks are unresolved. Provide a local retry when the lookup can be retried, while retaining the draft.
- Submit the final create/update mutation only after all required steps validate. Do not persist partial steps unless the backend workflow explicitly requires it; if it does, document how drafts recover after interruption and how each save is confirmed.
- Map server field errors back to their controls and show a non-field failure with the shared `Alert` above the affected `FormSection`. Keep the dialog, current step, and entered values after failure. Do not duplicate the same failure in multiple alerts and toasts.
- During a mutation, show the shared pending state, prevent duplicate submission, and guard step changes and dismissal where losing the in-flight draft would be unsafe. On confirmed success, invalidate only the route's identified query families and close or show the agreed success state.
- Reset transient draft and step state only after a deliberate cancel/close or confirmed completion. Opening a new record must not inherit a previous record's state.
- Follow `docs/porting/data-freshness.md` for each route's query freshness, refresh triggers, invalidation targets, and stale-data behavior. A step transition by itself is not a reason to poll or refetch unrelated page data.

## Accessibility and responsive behavior

- Every step has a visible name. The active step is announced as current; the progress is exposed with its current and total values. Keep step navigation as buttons, not clickable text or a visual-only progress bar.
- Give **Back**, **Continue**, **Review**, and the final save action clear names. Preserve the dialog's accessible heading/description, focus entry and restoration, and keyboard dismissal behavior; guard dismissal during an unsafe pending save.
- After a successful step transition, move focus to the active step heading or first relevant control and scroll the dialog body to its start. On validation failure, focus the first invalid control instead.
- Check long labels, errors, dropdown menus, calendars, and time controls at phone widths. Keep the body independently scrollable; keep the dialog header and action footer visible. Do not allow horizontal overflow or controls hidden behind the footer.
- At narrow widths, prefer compact step labels without truncating meaning. If the shared horizontal stepper cannot fit the actual labels and step count, shorten labels or use the established responsive step treatment rather than adding a private stepper.

## Implementation and review process

Before coding a multi-step dialog:

1. Read this standard, the Popup and Dialog Design Standard, the Interaction Standards, and the applicable route's data-freshness notes.
2. Trace the current screen and linked workflow: source/reference UI, fields, permissions, defaults, validation, loading and failure states, mutation contract, and current edit/prefill behavior.
3. Write a small step map: each step's user goal, included fields, required validation, dependent data, and the action that advances it. Confirm that each boundary matches the user's task, not just the component layout.
4. Decide what happens on Back, direct selection of completed steps, lookup failure, server rejection, cancel/reopen, and successful save before wiring the UI.
5. Build with the shared primitives and preserve existing domain rules and API semantics. Keep business-specific components and types in the feature module.
6. Review the finished dialog with the actual data and at phone, tablet, and desktop widths. Follow `docs/testing/agent-testing-playbook.md` for the full required responsive matrix and live UI evidence; a mocked component test alone is not a visual pass.

## Verification checklist

### Behavior and edge cases

- [ ] New and edit flows open on the intended first step with correct defaults or prefilled values.
- [ ] Forward navigation validates only the current step and focuses the first invalid field.
- [ ] Back and revisiting a completed step preserve the entire draft.
- [ ] Future steps cannot be selected early; relevant later steps revalidate when an upstream value changes.
- [ ] Lookup loading, lookup failure/retry, permission denial, and empty choices have clear local states and safe progression rules.
- [ ] Final save runs once, displays pending state, and cannot be dismissed unsafely while pending.
- [ ] Server field and form errors retain the current step and all user input; a corrected retry succeeds.
- [ ] Cancel/close and reopen do not leak one record's values into another.
- [ ] Success invalidates only documented query data and appears only after the server confirms the write.
- [ ] A separate review/confirmation step exists only where it improves a meaningful decision.

### Visual and accessibility review

- [ ] Shared Dialog shell, backdrop, header, `FormSection` surface, and persistent footer match the OS popup standard.
- [ ] Step labels, active/completed/unavailable state, and progress are clear and accessible.
- [ ] Body scrolls independently; header/footer remain usable; no horizontal overflow or clipped action appears.
- [ ] Focus enters, advances, and returns correctly; all steps work by keyboard and expose useful screen-reader names.
- [ ] Live review covers the responsive viewport matrix and captures screenshots for the implemented steps and important states.

Record confirmed defects and remedies in `docs/testing/qa-findings.md`. At the end of the slice, state which automated and live checks actually ran and list any unverified states.
