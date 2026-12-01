# Requirements Document

## Introduction

Wish & Dread ("A little wish. A little terror.") is an accountless web app for the Kiroween 2026 hackathon, Costume Contest category. A sender turns a celebration (birthday, anniversary, graduation, ceremony, job offer, or any custom occasion) into a short personalized horror greeting. The recipient opens a sealed letter, watches a normal greeting clip, is cut into a moderate jumpscare clip, and then reads a sincere final message. Horror comes from timing and atmosphere, with no strobes and no graphic gore.

This document is derived only from the authoritative project brief. It replaces an earlier version that contained guessed details. Requirement IDs are stable: criterion `N.M` belongs to Requirement N. Tasks in `tasks.md` and checks in `docs/TEST_REPORT.md` link to these IDs. Numeric limits appear as named configuration values defined in the Glossary, with defaults and verification duties listed in the Assumptions and Reversible Decisions section.

## Glossary

- **App**: The Wish & Dread Next.js (TypeScript) web application, including its server routes and scheduled jobs.
- **Creator**: The public, accountless sender-side flow that edits, previews, and publishes a Card.
- **Sender**: A person using the Creator.
- **Recipient**: A person who opens a Card link.
- **Card**: A published personalized greeting identified by an opaque Card_Link.
- **Card_Link**: A URL path containing only an opaque, unguessable token and no names, emails, or message text.
- **Player**: The single web player component used by Preview, Recipient_View, and Judge_Demo.
- **Preview**: The private Player session shown inside the Creator. Preview never sends email.
- **Recipient_View**: The Player session shown at a Card_Link.
- **Sealed_Letter**: The initial Recipient_View screen showing parchment, a wax seal, and an Open Letter control, with the twist hidden.
- **Greeting_Clip**: The first video slot, which shows a normal celebration.
- **Scare_Clip**: The second video slot, which contains the jumpscare.
- **Template**: The one built-in Greeting_Clip and Scare_Clip pair, described by the Template_Manifest.
- **Template_Manifest**: A small source-controlled file listing Template clip paths, durations, and metadata.
- **Slot**: Either the Greeting_Clip slot or the Scare_Clip slot.
- **Upload**: A Sender-supplied media file for one Slot.
- **Media_Pipeline**: The server-side process that probes, validates, and normalizes audio of an Upload.
- **Safe_Media**: Media that passed validation and audio-limit enforcement, or media made silent under the documented fallback.
- **Timed_Duration**: The sum of Greeting_Clip duration, Scare_Clip duration, and any transition time that adds playback time. The Final_Card is excluded.
- **Max_Timed_Duration**: 30 seconds.
- **Final_Card**: The untimed last screen showing the sincere final message, the sender name if shared, and the onward action.
- **Overlay_Text**: The opening text drawn over the Greeting_Clip.
- **Video_Frame**: The visible rectangle of the rendered video, excluding letterbox bars.
- **Anonymous_Card**: A Card whose sender display name is blank or whose anonymous option is selected.
- **Expiry_Time**: Exactly 7 days after the Card publish timestamp.
- **Cleanup_Job**: The scheduled, retryable server job that deletes expired and abandoned media.
- **Judge_Demo**: The separate public demo route that uses bundled assets and a sample greeting.
- **Demo_Switch**: The documented server-side environment variable or deployment setting that enables or disables Judge_Demo.
- **Email_Adapter**: The server-side provider interface with a local mock implementation and a Brevo implementation.
- **Mock_Mailbox**: The local development inbox written by the mock Email_Adapter, labeled "Local mock, not real email".
- **Max_Upload_Bytes**: The configured maximum Upload size.
- **Allowed_Formats**: The configured set of accepted container and codec combinations.
- **Peak_Cap**: The configured absolute true-peak ceiling in dBTP applied to every clip.
- **Loudness_Target**: The integrated loudness in LUFS toward which the Scare_Clip is attenuated to match the Greeting_Clip.
- **Short_Term_Limit**: The configured maximum short-window loudness in LUFS that catches sudden spikes in the Scare_Clip.
- **Loud_Fixture**: A deliberately loud test media file kept in the repository for audio verification.
- **Reduced_Motion**: The operating-system or browser preference `prefers-reduced-motion: reduce`.
- **Mobile_Viewport**: A viewport 360 px wide or wider.

## Requirements

### Requirement 1: Card content entry

**User Story:** As a Sender, I want to enter who the card is for, what the occasion is, and what it says, so that the greeting feels personal.

#### Acceptance Criteria

1. THE Creator SHALL provide a recipient name field, an occasion selector, an opening text field, and a final message field.
2. THE Creator SHALL offer built-in occasions for birthday, anniversary, graduation, ceremony, and job offer, and a custom occasion text field.
3. WHEN the Sender selects an occasion or changes the recipient name, THE Creator SHALL fill the opening text and final message fields with editable default text that includes the recipient name and the occasion.
4. WHEN the Sender has edited a text field, THE Creator SHALL keep the edited value when the occasion or recipient name later changes.
5. IF the recipient name, opening text, or final message is empty, THEN THE Creator SHALL show an English error beside the empty field and block publishing.
6. THE Creator SHALL provide an optional sender display name field and an anonymous option.
7. WHERE the sender display name is blank or the anonymous option is selected, THE App SHALL treat the Card as an Anonymous_Card.
8. THE Creator SHALL show all labels, hints, and errors in English.

### Requirement 2: Clip selection

**User Story:** As a Sender, I want to choose the greeting and scare clips independently, so that I can mix built-in and uploaded media.

#### Acceptance Criteria

1. THE Creator SHALL offer, for each Slot, a choice between the Template clip and an Upload.
2. THE App SHALL accept every combination of Template clip and Upload across the two Slots.
3. WHEN the Sender selects the Template for a Slot, THE Creator SHALL show the clip name and duration from the Template_Manifest.
4. THE App SHALL ship one Template that is selectable for every occasion.
5. THE App SHALL load the Template clip pair from the Template_Manifest without requiring Upload.
6. WHEN the Sender changes one Slot, THE Creator SHALL leave the other Slot selection unchanged.

### Requirement 3: Text styling and placement

**User Story:** As a Sender, I want to style and position my text, so that the card looks the way I intend on any screen.

#### Acceptance Criteria

1. THE Creator SHALL provide an Auto Style mode and a Customize mode for Overlay_Text.
2. WHILE Customize mode is active, THE Creator SHALL let the Sender change the font preset, font size, and color of Overlay_Text.
3. WHILE Customize mode is active, THE Creator SHALL let the Sender drag Overlay_Text on the Preview by mouse and by touch.
4. WHILE Overlay_Text has focus, THE Creator SHALL move Overlay_Text by a fixed step in response to the arrow keys.
5. THE Creator SHALL store the Overlay_Text position as fractions of the Video_Frame width and height.
6. WHEN the viewport size or video aspect ratio changes, THE Player SHALL re-render Overlay_Text at the stored fractional position within the new Video_Frame.
7. WHEN the Sender moves Overlay_Text toward an edge, THE Creator SHALL clamp the position so the full text box remains inside the readable bounds of the Video_Frame.
8. THE Creator SHALL let the Sender style the final message independently of Overlay_Text, including font preset, size, color, and placement on the Final_Card.
9. THE App SHALL provide an expressive horror typeface for titles and text presets, and an easy-to-read typeface for the editor, email, controls, and error messages.
10. THE App SHALL use only fonts whose license permits redistribution, and SHALL list each font license in the asset attributions.

### Requirement 4: Preview

**User Story:** As a Sender, I want to preview the scare and the whole card privately, so that I know what the Recipient will see.

#### Acceptance Criteria

1. THE Creator SHALL provide a Jumpscare preview and a Full preview.
2. THE Preview SHALL use the same Player, text layout, transitions, and audio rules as Recipient_View.
3. WHEN a Preview runs, THE App SHALL send no email and SHALL create no Card_Link.
4. WHILE an Upload is uploading or being processed by the Media_Pipeline, THE Creator SHALL show a status that states processing is in progress and that the Preview does not yet reflect final playback.
5. WHEN the Media_Pipeline finishes an Upload, THE Creator SHALL show a status that states the Preview reflects final playback.
6. THE Creator SHALL show the Timed_Duration and the Max_Timed_Duration next to the Preview.
7. IF the Timed_Duration exceeds the Max_Timed_Duration, THEN THE Creator SHALL show an English error stating the excess in seconds and SHALL block publishing.

### Requirement 5: Playback timeline

**User Story:** As a Recipient, I want the greeting to play and then cut into the scare, so that the surprise lands.

#### Acceptance Criteria

1. WHEN the Greeting_Clip ends, THE Player SHALL start the Scare_Clip automatically.
2. THE Player SHALL apply the atmosphere change either inside the cut or as an overlay on the end of the Greeting_Clip.
3. THE Player SHALL keep the Timed_Duration at or below the Max_Timed_Duration, counting any transition that adds time.
4. WHEN the Scare_Clip ends, THE Player SHALL show the Final_Card.
5. THE Final_Card SHALL be untimed and SHALL remain visible until the Recipient leaves the page.
6. THE Player SHALL render Overlay_Text over the Greeting_Clip during Greeting_Clip playback.
7. THE Player SHALL use no flashing content that exceeds three flashes in any one-second period.
8. THE Template Scare_Clip SHALL be stylized and contain no graphic gore.

### Requirement 6: Duration enforcement

**User Story:** As a project owner, I want the 30-second limit enforced by the server, so that no client can bypass it.

#### Acceptance Criteria

1. WHEN a Card is published, THE App SHALL compute the Timed_Duration from durations that the Media_Pipeline or the Template_Manifest verified on the server.
2. IF the server-computed Timed_Duration exceeds the Max_Timed_Duration, THEN THE App SHALL reject publishing with an English error and SHALL create no Card.
3. THE App SHALL ignore any client-supplied duration when computing the Timed_Duration.
4. THE Creator SHALL show the combined duration in the editor whenever either Slot changes.

### Requirement 7: Publishing and link sharing

**User Story:** As a Sender, I want to publish and then copy the link or email it, so that I can choose how to deliver the card.

#### Acceptance Criteria

1. WHEN the Sender publishes a valid Card, THE App SHALL persist the Card and return a Card_Link.
2. THE App SHALL offer Copy Link and Send by Email after publishing, without requiring the Sender to choose one permanently.
3. WHEN the Sender activates Copy Link, THE Creator SHALL copy the full Card_Link to the clipboard and confirm in English.
4. WHEN the Sender activates Send by Email, THE Creator SHALL require a recipient email address.
5. THE Creator SHALL require a recipient email address only for Send by Email.
6. IF an email attempt fails, THEN THE Creator SHALL keep the existing Card and the Copy Link action usable and SHALL show an English error.
7. THE App SHALL open each published Card_Link independently, without requiring any Sender session.
8. THE App SHALL keep all public Creator and Recipient_View flows accountless and SHALL provide no admin dashboard.

### Requirement 8: Sealed letter and recipient flow

**User Story:** As a Recipient, I want a mysterious letter that I open myself, so that the experience feels like a surprise.

#### Acceptance Criteria

1. WHEN a Recipient opens a valid Card_Link, THE Recipient_View SHALL show the Sealed_Letter with parchment, wax seal, ink, and dark red accents.
2. THE Sealed_Letter SHALL describe the page as a personal greeting from Wish & Dread and SHALL omit any reference to a jumpscare, horror, or warning about the content.
3. THE Recipient_View SHALL start no media playback before the Recipient activates Open Letter by click or tap.
4. WHEN the Recipient activates Open Letter, THE Recipient_View SHALL play the Greeting_Clip with Overlay_Text, then the transition and Scare_Clip, then show the Final_Card.
5. WHEN mood changes between scenes, THE Player SHALL show a slow blood-drip effect on selected decorative details.
6. WHERE Reduced_Motion is active, THE Player SHALL replace the blood-drip and transition animations with static or opacity-only equivalents.
7. THE Recipient_View SHALL keep the page out of fullscreen unless the Recipient requests fullscreen.
8. WHEN a Recipient reopens a valid Card_Link, THE Recipient_View SHALL start from a fresh Sealed_Letter.
9. WHEN a Card_Link is requested by any client, including an email link scanner, THE App SHALL leave the Card state unchanged and SHALL not mark the Card as used.
10. THE Recipient_View main flow SHALL be operable on a Mobile_Viewport and by keyboard alone.
11. THE Recipient_View SHALL give the Sealed_Letter, social preview metadata, and page title the same twist-free wording as the email.

### Requirement 9: Playback controls and failure handling

**User Story:** As a Recipient, I want control over sound and skipping, so that I can stay comfortable.

#### Acceptance Criteria

1. WHEN playback starts, THE Player SHALL start with sound off.
2. THE Player SHALL show a Sound On control, a mute control, and a Skip to Message control during playback.
3. WHEN the Recipient activates Sound On, THE Player SHALL enable audio for the current and following clips.
4. WHEN the Recipient activates mute, THE Player SHALL silence all audio.
5. WHEN the Recipient activates Skip to Message, THE Player SHALL stop all video and audio playback and show the Final_Card.
6. IF a clip cannot load or the browser blocks autoplay, THEN THE Player SHALL show an English message with a control to continue and a control to read the message.
7. WHEN the Recipient activates the control to read the message, THE Player SHALL show the Final_Card.
8. THE Player SHALL make every playback control reachable by keyboard and operable by touch on a Mobile_Viewport.

### Requirement 10: Final card

**User Story:** As a Recipient, I want an earnest closing message, so that the card ends warmly.

#### Acceptance Criteria

1. THE Final_Card SHALL show the final message in the font, size, color, and placement chosen by the Sender.
2. WHERE the Card is not an Anonymous_Card, THE Final_Card SHALL show the sender display name.
3. WHERE the Card is an Anonymous_Card, THE Final_Card SHALL omit the sender display name.
4. THE Final_Card SHALL provide exactly one onward action labeled "Prank someone else".
5. WHEN the Recipient activates "Prank someone else", THE App SHALL open the Creator.

### Requirement 11: Supported media and upload constraints

**User Story:** As a Sender, I want to know the upload rules before I upload, so that I do not waste time on rejected files.

#### Acceptance Criteria

1. THE Creator SHALL show the Allowed_Formats, Max_Upload_Bytes, and the per-clip and Max_Timed_Duration limits next to each Slot before any Upload begins.
2. THE App SHALL accept only Allowed_Formats, defined as MP4 (H.264 video with AAC or no audio) and WebM (VP9 or AV1 video with Opus or no audio).
3. THE Creator SHALL upload each file directly from the browser to private storage using a signed or presigned URL, bypassing serverless request body limits.
4. THE App SHALL bound the signed upload size to Max_Upload_Bytes.
5. WHILE a file uploads, THE Creator SHALL show upload progress as a percentage.
6. WHILE the Media_Pipeline processes an Upload, THE Creator SHALL show a processing state.
7. IF an upload or processing step fails, THEN THE Creator SHALL show an English message naming the cause and a retry action.
8. WHEN the Sender activates retry, THE App SHALL reuse the existing Slot and SHALL leave no duplicate media record.

### Requirement 12: Media validation

**User Story:** As a project owner, I want only valid media to become part of a card, so that playback never breaks or abuses storage.

#### Acceptance Criteria

1. WHEN an Upload completes, THE Media_Pipeline SHALL probe the file content to determine actual container, codecs, duration, and size, ignoring the file extension and the client-declared MIME type.
2. WHEN an Upload completes, THE Media_Pipeline SHALL verify that the file decodes.
3. IF the actual type is not in Allowed_Formats, the file is malformed, the file fails to decode, the size exceeds Max_Upload_Bytes, or the duration exceeds the Max_Timed_Duration, THEN THE Media_Pipeline SHALL reject the Upload with an English message naming the failed check and the corrective action.
4. THE App SHALL accept an Upload into a published Card only after the Media_Pipeline marks the Upload as Safe_Media.
5. THE App SHALL reject publishing when a Slot references media that is not Safe_Media.
6. THE App SHALL serve only Safe_Media to Preview and Recipient_View.

### Requirement 13: Audio level control

**User Story:** As a Recipient, I want the scare not to blast my ears, so that the surprise stays within safe digital levels.

#### Acceptance Criteria

1. WHEN the Media_Pipeline processes a clip that has an audio track, THE Media_Pipeline SHALL measure integrated loudness, true peak, and short-window loudness.
2. WHEN a clip's measured true peak exceeds the Peak_Cap, THE Media_Pipeline SHALL attenuate or limit the audio so that the resulting true peak is at or below the Peak_Cap, including when the Greeting_Clip has no audio.
3. WHEN both clips have audio, THE Media_Pipeline SHALL attenuate the Scare_Clip so that its integrated loudness is at or below the Greeting_Clip integrated loudness plus a configured offset.
4. WHEN the Scare_Clip short-window loudness exceeds the Short_Term_Limit, THE Media_Pipeline SHALL attenuate or limit the Scare_Clip so that the short-window loudness is at or below the Short_Term_Limit.
5. IF the Media_Pipeline cannot measure or enforce the limits for a clip, THEN THE App SHALL either strip the audio and mark the clip silent, or reject the Upload and request a corrected file.
6. THE Player SHALL play the same processed audio in Preview and Recipient_View.
7. THE Player SHALL apply the same audio rules in Preview and Recipient_View, including the initial sound-off state.
8. THE repository SHALL contain a Loud_Fixture and an automated check that records measured loudness, true peak, and short-window loudness before and after processing.
9. THE project documentation SHALL state each threshold, how the Media_Pipeline enforces the threshold, the measured before and after values for the Loud_Fixture, and that these are digital signal limits and that ear-level volume depends on the device.

### Requirement 14: Media processing path

**User Story:** As a project owner, I want a processing path that fits free-tier limits, so that the hackathon workload costs nothing.

#### Acceptance Criteria

1. THE Media_Pipeline SHALL use FFmpeg and FFprobe binaries supplied through the ffmpeg-static and ffprobe-static packages.
2. THE Media_Pipeline SHALL run in an execution environment whose verified limits for memory, execution time, and binary size accommodate a file of Max_Upload_Bytes.
3. THE project documentation SHALL record the verified official limits, the date of verification, and the source URL for hosting, storage, bandwidth, upload body size, media processing, cleanup scheduling, and email, before the architecture is committed.
4. THE Media_Pipeline SHALL run as a size-bounded server function, a separate free worker, or a local or CI step, as selected and recorded in the design.
5. IF the selected execution environment cannot run the Media_Pipeline for a given file, THEN THE App SHALL apply the fallback in criterion 13.5.
6. WHEN the Media_Pipeline finishes with success, THE App SHALL record the verified duration, audio measurements, and Safe_Media state in the database in one atomic update.
7. IF the Media_Pipeline fails partway, THEN THE App SHALL leave the Slot in a retryable state with no partially processed file served.

### Requirement 15: Opaque links and private media access

**User Story:** As a Sender, I want my card links and videos kept private, so that strangers cannot find my content.

#### Acceptance Criteria

1. THE App SHALL generate each Card_Link token from at least 128 bits of cryptographically secure randomness.
2. THE App SHALL exclude names, email addresses, and message text from every URL.
3. THE App SHALL store Uploads in private storage with no public object URL.
4. WHEN a client requests Card media, THE App SHALL check that the Card exists and has not reached the Expiry_Time before streaming or signing the media.
5. THE App SHALL exclude recipient email addresses and message contents from application logs.
6. THE App SHALL send responses for unknown tokens that are indistinguishable in status and body from responses for malformed tokens.

### Requirement 16: Expiration

**User Story:** As a Sender, I want cards to disappear after a week, so that content does not linger.

#### Acceptance Criteria

1. THE App SHALL set the Expiry_Time of each normal Card to exactly 7 days after the publish timestamp.
2. WHEN a request for a Card or its media arrives at or after the Expiry_Time, THE App SHALL refuse the request, independent of whether the Cleanup_Job has run.
3. WHEN a Recipient opens an expired Card_Link, THE App SHALL show "This surprise has expired" and SHALL include no call to create a new card.
4. THE App SHALL read the current time from a single server clock abstraction that tests can override.
5. THE App SHALL keep, for an expired Card, only the token, the publish timestamp, the Expiry_Time, and an expired flag.
6. THE project documentation SHALL state the retention of expired-card metadata.

### Requirement 17: Cleanup

**User Story:** As a project owner, I want expired and abandoned media deleted, so that storage stays within free limits.

#### Acceptance Criteria

1. WHEN the Cleanup_Job runs, THE Cleanup_Job SHALL delete the uploaded videos of every Card whose Expiry_Time has passed.
2. WHEN the Cleanup_Job runs, THE Cleanup_Job SHALL delete Uploads that were never attached to a published Card after a configured abandonment age.
3. THE Cleanup_Job SHALL leave Template assets and Judge_Demo assets intact.
4. IF a deletion fails, THEN THE Cleanup_Job SHALL record the failure and retry the deletion on the next run without affecting other deletions.
5. THE Cleanup_Job SHALL run on a schedule within the free cron limits recorded in the documentation.
6. WHEN the Cleanup_Job deletes media, THE Cleanup_Job SHALL delete the stored object before it clears the media reference.
7. THE Cleanup_Job SHALL reject invocation without a server-side secret.

### Requirement 18: Judge demo

**User Story:** As a judge, I want a public demo that works without setup, so that I can evaluate the product immediately.

#### Acceptance Criteria

1. THE App SHALL provide Judge_Demo at a route separate from normal Card creation.
2. THE Judge_Demo SHALL use Template assets and a sample greeting and SHALL follow the same Recipient flow as Recipient_View.
3. THE Judge_Demo SHALL create no persistent Card_Link and SHALL accept no Upload.
4. THE Judge_Demo SHALL not be subject to the Expiry_Time rule.
5. WHILE the Demo_Switch is on, THE App SHALL serve Judge_Demo.
6. WHEN the Demo_Switch is turned off, THE App SHALL respond to Judge_Demo requests with an English unavailable page.
7. THE project documentation SHALL describe how the team changes the Demo_Switch and SHALL state that the switch is on throughout judging.

### Requirement 19: Email invitation content

**User Story:** As a Recipient, I want a short, clear invitation, so that I trust the message and the twist stays hidden.

#### Acceptance Criteria

1. THE App SHALL send an HTML email and a plain-text alternative built from one fixed English template.
2. WHERE the Card is not an Anonymous_Card, THE App SHALL set the subject to "You have a surprise from [sender name]".
3. WHERE the Card is an Anonymous_Card, THE App SHALL set the subject to "You have a mystery letter".
4. WHERE the Card is an Anonymous_Card, THE App SHALL omit the sender display name from the email subject, body, and headers, and from Recipient_View.
5. THE email SHALL state that it is a personal greeting from Wish & Dread and SHALL contain one button linking to the official App Card_Link.
6. THE email SHALL contain no media, no jumpscare reference, and no final message text.
7. THE App SHALL set the From address from server configuration and SHALL control all headers and the body, with no Sender-supplied header or markup.
8. THE App SHALL escape every Sender-supplied value inserted into the email.
9. THE App SHALL send each email to exactly one recipient.

### Requirement 20: Email delivery safety

**User Story:** As a project owner, I want email sending to be bounded and honest, so that the app cannot be abused or misreport results.

#### Acceptance Criteria

1. THE App SHALL send email through the Email_Adapter interface.
2. THE App SHALL provide a mock Email_Adapter as the default and a Brevo Email_Adapter that uses an API key or SMTP credentials from server-only environment variables.
3. THE Mock_Mailbox SHALL label every message "Local mock, not real email" in its interface and in its stored output.
4. WHEN the Email_Adapter reports provider acceptance, THE App SHALL record the send as accepted and show an accepted status to the Sender.
5. IF the provider rejects the send or does not respond, THEN THE App SHALL record the send as failed and SHALL not show an accepted status.
6. WHEN the same Card and recipient send request repeats within a configured window or carries the same idempotency key, THE App SHALL send no additional email and SHALL return the status of the first send.
7. THE App SHALL enforce server-side send limits per Card, per client address, and per day, using a rate-limit store.
8. IF a send limit is exceeded, THEN THE App SHALL refuse the send with an English message that states when the Sender can retry.
9. THE App SHALL keep provider keys out of client bundles, responses, and logs.
10. WHILE no email credentials are configured, THE App SHALL keep Copy Link and Judge_Demo fully working.
11. THE project documentation SHALL state the verified provider sender or domain requirement, any test-only recipient restriction, the upgrade trigger, and the account setup steps.
12. THE project documentation SHALL state exactly how far real email delivery was verified, naming the inbox used and its authorization.

### Requirement 21: Upload and request abuse bounds

**User Story:** As a project owner, I want public endpoints bounded, so that free-tier resources are not exhausted.

#### Acceptance Criteria

1. THE App SHALL enforce Max_Upload_Bytes at signed-URL issuance and again after upload.
2. THE App SHALL enforce a per-client rate limit on signed-URL issuance, publishing, and email sends.
3. IF a client exceeds a rate limit, THEN THE App SHALL respond with HTTP 429 and an English message.
4. THE App SHALL limit the number of unpublished Uploads per client address within a configured window.
5. IF a publish, upload, or email step fails midway, THEN THE App SHALL leave the Card, media, and email records in a state that a retry can complete without duplicates.

### Requirement 22: Responsive and accessible interface

**User Story:** As a Sender or Recipient on any device, I want a usable interface, so that I can complete the flow without barriers.

#### Acceptance Criteria

1. THE App SHALL render the Creator and Recipient_View without horizontal scrolling on a Mobile_Viewport.
2. THE App SHALL make every Creator control and Recipient_View control operable by keyboard with a visible focus indicator.
3. THE App SHALL provide a non-drag alternative for every drag interaction.
4. THE App SHALL give every interactive control an accessible name in English.
5. THE App SHALL show every error state in English with a description of the cause and a next step.
6. THE App SHALL render the interface with the easy-to-read typeface at text sizes of at least 16 px for body text and controls.

### Requirement 23: Configuration, secrets, and deployment

**User Story:** As a team member, I want a reproducible deployable setup, so that I can run, test, and ship the app.

#### Acceptance Criteria

1. THE repository SHALL contain an `.env.example` listing every environment variable with no values filled in.
2. THE repository SHALL ignore local secret files, including `.env` and `.env.local`, through `.gitignore`.
3. THE repository SHALL provide documented commands for install, run, migrate, build, lint, type check, test, and verify.
4. THE repository SHALL provide database migrations that apply from an empty database.
5. THE project documentation SHALL justify the chosen stack and record the reasons for the storage provider, database, rate-limit store, fonts, and bundled clip pair as reversible decisions.
6. THE project SHALL use no paid dependency for the intended hackathon workload.
7. WHERE deployment credentials and authorization exist, THE team SHALL verify the deployed App and record the result in `docs/TEST_REPORT.md`.
8. IF deployment credentials or authorization are absent, THEN THE project documentation SHALL list the exact steps and name the outstanding check.
9. THE project documentation SHALL state the exact local run command, the verified URLs, the files to read first, the end-to-end checks that passed, and the external setup that remains.

### Requirement 24: Template maintenance

**User Story:** As a maintainer, I want to replace the template clips in the repository, so that updates ship with the next build.

#### Acceptance Criteria

1. THE App SHALL read Template clip paths and metadata only from the Template_Manifest.
2. WHEN the team changes the Template_Manifest or Template clip files and rebuilds, THE App SHALL use the changed Template.
3. THE repository SHALL provide a script that checks each Template_Manifest entry against the actual file for existence, decodability, duration, audio limits, and the Max_Timed_Duration.
4. IF a Template_Manifest check fails, THEN THE script SHALL exit with a nonzero status and an English message naming the failed entry.
5. THE `docs/TEMPLATES.md` file SHALL document the steps to replace clips and update and check metadata in development.
6. THE repository SHALL include an attribution and license record for every bundled clip, font, and sound.

### Requirement 25: Kiro workspace artifacts

**User Story:** As a hackathon team, I want real Kiro features used and documented, so that judges can see how Kiro shaped the project.

#### Acceptance Criteria

1. THE repository SHALL track the root `.kiro` directory in Git.
2. THE repository SHALL contain `.kiro/specs/wish-and-dread/requirements.md`, `design.md`, and `tasks.md`, where `design.md` includes Mermaid actor flows, the architecture, the card lifecycle, the data model, and key tradeoffs.
3. THE `tasks.md` file SHALL link each task to requirement IDs and checks, and SHALL mark a task complete only after the work is done.
4. THE repository SHALL contain `.kiro/steering/product.md`, `tech.md`, and `structure.md`, aligned with the actual repository and stack.
5. THE repository SHALL contain two Agent Skills, `.kiro/skills/wish-dread-media-qa/` and `.kiro/skills/wish-dread-release-check/`, each with a SKILL.md whose frontmatter follows the current official Kiro format, and each naming real scripts or docs and how to invoke them.
6. THE repository SHALL contain a project custom agent in `.kiro/agents/` for QA and release review, with relevant steering and skill resources and minimum tool access.
7. THE repository SHALL contain at least one project Hook with a supported trigger that runs a fast local check, and the documentation SHALL state the command that runs the underlying check directly.
8. THE `docs/KIRO_USAGE.md` file SHALL state what Kiro did, the files that demonstrate the work, the reproduction steps, and whether each feature was configured only or exercised.
9. THE `docs/DEVPOST.md` file SHALL base its Kiro claims only on the evidence in `docs/KIRO_USAGE.md`.

### Requirement 26: Documentation and submission materials

**User Story:** As a team member, I want complete, honest documentation, so that judges and maintainers can follow and verify the project.

#### Acceptance Criteria

1. THE repository SHALL contain `README.md`, `docs/DEPLOYMENT.md`, `docs/TEMPLATES.md`, `docs/JUDGE_GUIDE.md`, `docs/TEST_REPORT.md`, `docs/KIRO_USAGE.md`, `docs/DEVPOST.md`, `docs/DEMO_SCRIPT.md`, `LICENSE`, and an asset attributions file, all in English.
2. THE `LICENSE` file SHALL contain the MIT license unless the team records a different choice.
3. THE `docs/TEST_REPORT.md` file SHALL list, for each check, the requirement IDs, the command or scenario, the expected result, the actual result, and an evidence link, and SHALL mark every unverified item as unverified.
4. THE `docs/DEVPOST.md` file SHALL provide a Costume Contest draft with fields for the live app URL, the public GitHub repository URL, and the public YouTube video URL, and SHALL label each missing URL.
5. THE `docs/DEMO_SCRIPT.md` file SHALL provide a timed shot list under 3 minutes that shows the working product within the first 15 seconds, tells one anniversary greeting story, shows the Kiro spec and Hook on screen, uses licensed audio and visuals, and includes an English subtitles plan.
6. THE project SHALL treat public posting, domain purchase, YouTube upload, and final Devpost submission as actions that require team authorization, and SHALL prepare materials only.
7. THE documentation SHALL use short English Markdown, Mermaid diagrams, tables, and real commands, and SHALL link each fact to its source of truth.

### Requirement 27: Verification

**User Story:** As a project owner, I want required scenarios verified and recorded, so that completion claims are backed by evidence.

#### Acceptance Criteria

1. THE project SHALL pass build, lint, and type checks, and focused automated tests for duration enforcement, expiration, audio limits, and email idempotency.
2. THE project SHALL record manual or automated browser runs at a Mobile_Viewport and at a desktop viewport, and in WebKit where available, naming what was and was not tested.
3. THE project SHALL verify the anniversary scenario: bundled clips, personal text, dragged Overlay_Text, Jumpscare preview, publish, opening in a separate browser session, mobile typography and placement, scene order, untimed final message, "Prank someone else", and fresh playback on reopen.
4. THE project SHALL verify publishing with each of the four Template and Upload Slot combinations.
5. THE project SHALL verify rejection of a Card whose Timed_Duration exceeds the Max_Timed_Duration.
6. THE project SHALL verify that the Loud_Fixture is attenuated or made silent according to requirement 13, end to end through Preview and Recipient_View.
7. THE project SHALL verify mute, Skip to Message, and a media load failure.
8. THE project SHALL verify anonymous and named email through the configured Email_Adapter, link function, anonymity, duplicate-submit protection, and provider failure with Copy Link still available, and SHALL record whether the Mock_Mailbox or a real provider was used.
9. THE project SHALL verify, with an overridden clock advanced past 7 days, that the Card and its media cannot load, that the Cleanup_Job deletes the correct assets, and that the expired page has no call to action.
10. THE project SHALL verify that Judge_Demo works independent of the 7-day rule and that turning the Demo_Switch off disables Judge_Demo.

### Requirement 28: Build order and optional AI

**User Story:** As a team, I want a defined delivery order and no AI dependency, so that the core product ships reliably.

#### Acceptance Criteria

1. THE project SHALL deliver work in this order: vertical slice (Sealed_Letter, Template, reveal, persistent Card, independently openable link); text editor, Preview, independent Upload, media validation, and audio control; email, expiration, cleanup, Judge_Demo, error states, and visual polish; build and test verification; documentation and submission materials.
2. THE App SHALL deliver every core requirement without any AI credential.
3. WHERE an AI feature is added after the core requirements pass, THE App SHALL provide a usable fallback when the AI service is unavailable.
4. WHERE AI video generation is added, THE project SHALL use only a free path and SHALL document the fallback.

### Requirement 29: Cinematic backdrop

> **Retired (2026-12-01).** Replaced by Requirements 30 to 34. The team removed the backdrop video from every route. The criteria below stay for traceability with task 14 and its evidence, and no longer apply.

**User Story:** As a visitor, I want the landing page and the creator to sit on an atmospheric video backdrop, so that the product feels like the horror greeting it makes.

#### Glossary additions

- **Backdrop**: One decorative, team-recorded video (`public/backdrop/intro.mp4`) shown behind the page on `/`, `/create` and `/demo`.
- **Intro_End**: 2.15 seconds into the Backdrop video (`BACKDROP.introEndSeconds` in `lib/config.ts`).
- **Held_Frame**: The Backdrop paused at Intro_End.
- **Outro**: The part of the Backdrop video after Intro_End, played once after a successful publish and ending on its last frame.

#### Acceptance Criteria

1. WHEN a visitor loads `/`, THE App SHALL show the Backdrop paused at second 0 with a description of the project and its process and an "Explore" control, and SHALL play no media and no sound before the visitor activates "Explore".
2. WHEN the visitor activates "Explore", THE App SHALL play the Backdrop from second 0 to Intro_End with sound, pause it at Intro_End, and then show the landing content (title, tagline, "Create a card", and "Open the judge demo" while the Demo_Switch is on).
3. WHEN a visitor loads `/create` or `/demo`, or navigates to them from within the App, THE App SHALL show the Held_Frame as the page backdrop.
4. THE App SHALL show no Backdrop on `/c/[token]`, so the Sealed_Letter keeps its twist-free wording and no media plays before Open Letter.
5. WHEN a Sender publishes a Card successfully, THE Creator SHALL play the Outro with sound while the form is hidden, end on the last frame of the video, and then show the share section over that frame.
6. THE Creator SHALL not play the Outro when validation or publishing fails.
7. WHEN the Outro cannot load, fails, is skipped with the Skip control, or exceeds a safety timeout, THE Creator SHALL show the share section immediately.
8. THE Creator SHALL create the Card when publishing succeeds, independent of whether the Outro finishes, so the Card_Link is never lost.
9. WHEN the Sender starts another card or the Recipient activates "Prank someone else", THE App SHALL return the Backdrop to the Held_Frame.
10. WHILE the Backdrop plays with sound, THE App SHALL provide a mute control and SHALL start sound only after a visitor gesture (Explore or Seal & publish).
11. WHERE Reduced_Motion is active, THE App SHALL show the Held_Frame and the landing content immediately without an Explore gate, SHALL not animate the Backdrop, and SHALL show the share section immediately after publishing.
12. THE Backdrop video SHALL contain no flashing that exceeds three flashes in any one-second period, and its audio SHALL stay within the Peak_Cap and Short_Term_Limit.
13. THE Backdrop SHALL be decorative: hidden from assistive technology, behind all content, with text over it meeting a contrast ratio of at least 4.5:1.
14. THE project documentation SHALL record the Backdrop video and its still frames in the asset attributions as original footage recorded by the team.

### Requirements 30 to 34: Wish and Dread moods (added 2026-12-01)

The App now has two moods. The site first looks like an ordinary, friendly card maker (Wish). A spider hanging in one corner is the only hint of the other side. Pulling the spider "unmasks" the site into its horror costume (Dread). A Wish card is a sincere greeting with no scare. A Dread card keeps the original greeting, jumpscare and final card flow. The Sender picks the mood; the Recipient never does.

#### Glossary additions

- **Mood**: `wish` or `dread`. Chosen by the Sender on `/` and stored on the Card.
- **Wish_Look**: White background, friendly icons, a plain Arial logo reading "Wish", and the Wish fonts (Playfair Display and Dancing Script).
- **Dread_Look**: Dark red and black background, cobwebs, Halloween icons, the full "Wish & Dread" logo in a dripping typeface, and the Dread fonts (Nosifer and Creepster).
- **Spider_Lure**: A spider hanging from a top corner of `/` on a thread drawn in code, swaying gently.
- **Pull_Threshold**: The pull distance past which a released Spider_Lure triggers the Unmasking (`SPIDER.pullThresholdPx` in `lib/config.ts`).
- **Unmasking**: The animated change from Wish_Look to Dread_Look: background color shift, the logo gains "& Dread" in a dripping typeface, cobwebs spread from the corner, and each Wish icon morphs into its paired Dread icon.
- **Icon_Pair**: A Wish icon and a Dread icon with a similar silhouette (for example balloon and ghost, heart and bat, pumpkin and witch cat).
- **Unmask_Sound**: A short sound of the spider dropping and wind, with no laughter, at most 3 seconds long.
- **Envelope**: The sealed screen and the Link_Preview_Image for both moods: a plain envelope with the recipient name and a stamp.
- **Link_Preview_Image**: The Open Graph image shown when a Card_Link is pasted into a chat app.

### Requirement 30: Landing page and the Spider_Lure

**User Story:** As a visitor, I want the site to look like a normal card maker with one odd spider, so that pulling it feels like discovering a secret.

#### Acceptance Criteria

1. WHEN a visitor loads `/`, THE App SHALL show the Wish_Look with a "Create a card" button, the Spider_Lure, a small hint reading "psst… don't pull the spider", and no media playback or sound.
2. WHILE no pull is in progress, THE Spider_Lure SHALL sway gently with no flashing.
3. WHILE the visitor drags the Spider_Lure down by mouse or touch, THE App SHALL stretch the thread to follow the pointer and darken the page in proportion to the pull distance, without scrolling the page.
4. IF the visitor releases the Spider_Lure before the Pull_Threshold, THEN THE App SHALL spring the spider back and restore the Wish_Look.
5. WHEN the visitor releases the Spider_Lure past the Pull_Threshold, THE App SHALL run the Unmasking and play the Unmask_Sound, SHALL keep the visitor on `/` in the Dread_Look, and SHALL turn the "Create a card" button into a Dread button labeled "Plan the scare" that opens the Creator in the Dread mood only when activated.
6. THE Spider_Lure SHALL be a focusable control with the accessible name "Pull the spider", and activating it by click, tap, Enter or Space SHALL have the same effect as a pull past the Pull_Threshold.
7. WHEN the visitor activates "Create a card" before the Unmasking, THE App SHALL open the Creator in the Wish mood with no Unmasking.
13. WHEN the Unmasking finishes, THE App SHALL announce the change to assistive technology, and WHERE the visitor started the Unmasking from the keyboard, THE App SHALL move focus to the "Plan the scare" button.
8. THE App SHALL play the Unmask_Sound only as part of the gesture that starts the Unmasking, and SHALL show no separate sound control on `/` (team decision 2026-12-01: sound on `/` is always on). The Player keeps its own sound-off start, Sound On and mute controls (9.1 to 9.4).
9. WHERE Reduced_Motion is active, THE App SHALL show the Spider_Lure without sway, and SHALL replace the Unmasking with an opacity-only crossfade.
10. THE Unmasking SHALL finish within 3 seconds and SHALL contain no flashing that exceeds three flashes in any one-second period.
11. WHEN a visitor returns to `/`, THE App SHALL show the Wish_Look again.
12. THE Unmask_Sound SHALL stay within the Peak_Cap and the Short_Term_Limit.

### Requirement 31: Creator in each mood

**User Story:** As a Sender, I want the Creator to match the mood I picked, so that a sincere card never shows horror and a prank card feels ominous.

#### Acceptance Criteria

1. THE Creator SHALL read the Mood from the route and SHALL offer no control to switch the Mood; the Sender changes the Mood only by returning to `/`.
2. WHILE the Mood is `wish`, THE Creator SHALL use the Wish_Look, offer only Wish Templates and Wish font presets, show one Greeting_Clip Slot, and hide the Scare_Clip Slot and the Jumpscare preview.
3. WHILE the Mood is `wish`, THE Creator SHALL let the Sender choose a Wish Template or an Upload for the Greeting_Clip Slot.
4. WHILE the Mood is `dread`, THE Creator SHALL use the Dread_Look, offer only Dread Templates and Dread font presets, and keep both Slots, the Jumpscare preview and the Full preview.
5. WHEN the Mood is `wish`, THE App SHALL compute the Timed_Duration from the Greeting_Clip alone.
6. WHEN a Card is published, THE App SHALL store its Mood and SHALL reject publishing with an English error if a Wish Card has a Scare_Clip Slot, a Dread Card lacks one, or a Slot names a Template of the other Mood.
7. THE Creator SHALL fill default opening text and final message in the voice of the Mood: sincere for `wish`, teasing for `dread`.

### Requirement 32: Recipient flow in each mood

**User Story:** As a Recipient, I want every card to arrive looking harmless, so that a Dread card still surprises me.

#### Acceptance Criteria

1. THE Recipient_View SHALL show the same Envelope, wording, page title and social preview metadata for both Moods, so that nothing reveals the Mood before Open Letter.
2. THE Recipient_View SHALL not ask the Recipient to choose a Mood.
3. WHEN the Recipient opens a Wish Card, THE Player SHALL play the Greeting_Clip with Overlay_Text in the Wish_Look and then show the Final_Card in the Wish_Look, with no transition and no Scare_Clip.
4. WHEN the Recipient opens a Dread Card, THE Player SHALL play the Greeting_Clip in the Wish_Look, run the Unmasking during the transition, play the Scare_Clip, and show the Final_Card in the Dread_Look.
5. THE Player SHALL count the Unmasking as transition time in the Timed_Duration of a Dread Card.
6. THE Final_Card of a Wish Card SHALL have exactly one onward action labeled "Make your own card", linking to `/`.
7. THE Final_Card of a Dread Card SHALL have exactly one onward action labeled "Prank someone else", linking to the Creator in the Dread mood.
8. THE Player SHALL apply sound off at start, Sound On, mute and Skip to Message in both Moods.
9. THE Preview SHALL show the same Mood flow as Recipient_View.

### Requirement 33: Link preview image

**User Story:** As a Sender, I want my link to show a pretty envelope when I paste it into a chat, so that the Recipient wants to open it.

#### Acceptance Criteria

1. WHEN a client requests the Link_Preview_Image of a valid Card, THE App SHALL return a 1200 × 630 image of the Envelope showing the recipient name and a stamp.
2. THE Link_Preview_Image SHALL look the same for both Moods and SHALL show no sender name, no jumpscare reference and no message text.
3. WHEN a client requests the Link_Preview_Image of an unknown, malformed or expired token, THE App SHALL return one generic Envelope image with no name, identical for all three cases.
4. THE App SHALL generate the Link_Preview_Image without changing the Card state (8.9).

### Requirement 34: Template catalog per mood

**User Story:** As a Sender, I want several clips to pick from in each mood, so that cards do not all look the same.

#### Acceptance Criteria

1. THE App SHALL ship four Wish Templates, each with a Greeting_Clip, and four Dread Templates, each with a Greeting_Clip and a Scare_Clip.
2. THE Template_Manifest SHALL record the Mood, label, license and source URL of every Template.
3. THE manifest check script SHALL verify every entry as in 24.3, and SHALL fail when a Dread Template lacks a Scare_Clip, a Wish Template has one, or a Dread pair plus the Unmasking exceeds the Max_Timed_Duration.
4. THE App SHALL use only clips that are original or under a license that permits redistribution (for example Pexels, Pixabay or Mixkit), and SHALL record each in the asset attributions.
5. THE Dread Scare_Clips SHALL stay stylized, with no graphic gore and no flashing beyond three flashes per second.

#### Criteria changed by Requirements 30 to 34

| Criterion | Change |
|---|---|
| 2.1, 2.6, 4.1 | The Scare_Clip Slot and the Jumpscare preview exist only in the Dread mood (31.2, 31.4) |
| 2.4 | One Template becomes four Templates per Mood (34.1) |
| 3.9 | Each Mood has its own display fonts; Atkinson Hyperlegible stays the readable UI font in both (31.2, 31.4) |
| 5.1 to 5.4, 8.4, 8.5 | Apply to Dread Cards. Wish Cards go from greeting straight to the Final_Card (32.3) |
| 8.1 | The sealed screen is the Envelope for both Moods (32.1) |
| 10.4, 10.5 | The onward action depends on the Mood (32.6, 32.7) |
| 18.2 | Judge_Demo plays a Dread Template |
| 29 | Retired; no backdrop video |

### Requirements 35 to 40: Occasion themes, animated cards and the card fly-in (added 2026-12-01)

Each occasion now has its own look in both moods. There are five occasions. Each has one Wish Template and one Dread Template. A Template is either a video pair or an animated card drawn in the browser. These requirements replace Requirement 34 and change the sound and gore rules (Requirement 39). Christmas and Halloween are built first so the team can test both Template kinds.

#### Glossary additions

- **Occasion_Theme**: One of `anniversary`, `birthday`, `christmas`, `halloween`, `congrats`. `custom` uses the `congrats` theme. Congrats celebrates any new achievement in a cheerful way, not only a graduation.
- **Template_Kind**: `video` (a Greeting_Clip, plus a Scare_Clip in Dread) or `card` (an Animated_Card).
- **Animated_Card**: A letter on cream or white paper with occasion decoration, animated in the browser with the Sender's opening text. It has no video file.
- **Burn_Transform**: In a Dread Animated_Card, the opening text bleeds, then the paper burns in spreading patches with glowing edges until it is black, then a dark version of the letter appears.
- **Card_Jumpscare**: A stylized face or ghost that lunges toward the screen with a sound, about 1 second long, inside the Burn_Transform.
- **Card_Fly_In**: For a video Template, the card rises out of the opened envelope and flies toward the screen until it fills the view, then the video plays inside the card frame.
- **Theme_Envelope**: The sealed envelope drawn for one Occasion_Theme. The Wish and Dread Templates of an occasion share it.
- **Envelope_Hint**: A subtle invitation to open: the envelope wiggles once, the seal glints once, and a short line reads "Break the seal to open".

### Requirement 35: Occasion themes

**User Story:** As a Sender, I want each occasion to look like itself in both moods, so that a Christmas card feels like Christmas and its dark side feels like a dark Christmas.

#### Acceptance Criteria

1. THE Creator SHALL offer the occasions Anniversary, Birthday, Christmas, Halloween, Congrats and Something else (custom), and SHALL no longer offer Graduation, Ceremony or Job offer.
2. THE App SHALL ship, for every Occasion_Theme, one Wish Template and one Dread Template, ten Templates in total.
3. WHEN the Sender selects an occasion, THE Creator SHALL select that occasion's Template for the current Mood. For a video Template the Sender MAY replace each clip with an Upload, as in 2.2. For an Animated_Card Template the card is one piece: the Sender keeps the card or replaces it with uploaded clips (the greeting in Wish, both clips in Dread).
4. THE App SHALL use these Template_Kinds:

| Occasion | Wish | Dread |
|---|---|---|
| Anniversary | video | video |
| Birthday | video | video |
| Christmas | card | card |
| Halloween | card (cute: smiling pumpkins, small friendly ghosts) | video (dark, gloomy, shadows) |
| Congrats | video (confetti, cheerful) | video |

5. THE Creator SHALL fill default opening text and final message for each occasion in the voice of the Mood.
6. THE Template_Manifest SHALL record, for every Template, the occasion, Mood, Template_Kind, label, durations, license and source.

### Requirement 36: Animated card Templates

**User Story:** As a Recipient, I want a card that comes alive on screen, so that it feels like a real letter even without a video.

#### Acceptance Criteria

1. WHEN an Animated_Card plays, THE Player SHALL draw the letter on cream or white paper with the occasion decoration (for example falling snow and a fir tree for Christmas, cute pumpkins and ghosts for Halloween Wish) and the Overlay_Text in the Sender's style.
2. THE Template_Manifest SHALL give each Animated_Card a fixed duration, and THE App SHALL count it as the Greeting_Clip duration in the Timed_Duration.
3. WHEN a Dread Animated_Card plays, THE Player SHALL start with the same letter as the Wish card of that occasion, then run the Burn_Transform, the Card_Jumpscare and the dark letter, and then show the Final_Card.
4. THE Burn_Transform SHALL make the text bleed, then spread the burn across the paper in irregular patches with glowing edges, until the whole letter is black, and THE Player SHALL keep the mood dark and ominous afterward.
5. THE Player SHALL count the Burn_Transform, the Card_Jumpscare and the dark letter as transition time in the Timed_Duration.
6. WHERE Reduced_Motion is active, THE Player SHALL replace the burn spread and the lunge with opacity-only changes and a static image of the Card_Jumpscare.
7. THE Player SHALL render Animated_Cards with the same Player in Preview, Recipient_View and Judge_Demo (4.2).

### Requirement 37: Video Templates and the card fly-in

**User Story:** As a Recipient, I want the video to arrive like a card coming out of the envelope, so that it feels like a gift and not a link.

#### Acceptance Criteria

1. WHEN the Recipient opens a Card whose greeting is a video (a video Template or an Upload), THE Player SHALL run the Card_Fly_In and then play the Greeting_Clip inside the card frame with Overlay_Text.
2. THE Card_Fly_In SHALL not follow device tilt and SHALL not use the camera.
3. THE Dread video Templates SHALL pair a bright Greeting_Clip and a dark Scare_Clip of the same scene, joined by a designed transition.
4. THE video Templates SHALL be made by the team from original illustrations with layered motion (parallax, particles, light), with no visible artifacts typical of AI video, and SHALL be recorded in the asset attributions.
5. THE Player SHALL keep Overlay_Text placement as fractions of the Video_Frame inside the card frame (3.5, 3.6).

### Requirement 38: Theme envelope and opening

**User Story:** As a Recipient, I want a lovely envelope that invites me to open it, so that I open it without guessing what is inside.

#### Acceptance Criteria

1. THE Recipient_View SHALL show the Theme_Envelope of the Card's occasion, identical for the Wish and Dread Templates of that occasion, with twist-free wording (8.2, 32.1).
2. THE Recipient_View SHALL show the Envelope_Hint once after the envelope appears, with no flashing.
3. WHEN the Recipient opens an Animated_Card, THE Recipient_View SHALL raise the letter out of the envelope, lay the envelope down behind it, and start the card.
4. WHEN the Recipient opens a video Card, THE Recipient_View SHALL open the envelope and run the Card_Fly_In.
5. THE Link_Preview_Image stays one Envelope for all Cards (Requirement 33).

### Requirement 39: Sound and gore rules (changed 2026-12-01)

**User Story:** As a team, we want the scare to have sound from the first tap and allow some blood, so that the costume lands.

#### Acceptance Criteria

1. WHEN the Recipient activates Open Letter, THE Player SHALL turn sound on as part of that gesture, and SHALL keep a mute control visible for the rest of playback.
2. THE Player SHALL play short sound effects at the envelope opening, the Burn_Transform, the Card_Jumpscare and the video transition, within the Peak_Cap and the Short_Term_Limit.
3. THE Dread Templates MAY show stylized blood (drips, splatter, writing in blood) and SHALL show no open wounds, organs or dismemberment.
4. THE App SHALL keep the no-flashing rule: no more than three flashes in any one-second period (5.7).

### Requirement 40: Landing page banners per occasion

**User Story:** As a visitor, I want the examples to show every occasion, so that I see what each card looks like in both moods.

#### Acceptance Criteria

1. THE landing page SHALL show five occasion banners: Anniversary as one wide banner, then Birthday, Christmas, Halloween and Congrats in two rows of two.
2. THE Anniversary and Birthday banners SHALL keep their current Wish and Dread pictures and their nightfall transform.
3. THE Christmas, Halloween and Congrats banners SHALL each have a new Wish picture and a Dread twin with the same composition, and SHALL use the same nightfall transform.
4. THE occasion chips SHALL list the five occasions and Something else.

#### Criteria changed by Requirements 35 to 40

| Criterion | Change |
|---|---|
| 1.2 | Occasions are those in 35.1 |
| 2.4, 34.1 | One Template per Occasion_Theme and Mood (35.2); Requirement 34 is replaced |
| 5.8, 34.5 | Stylized blood is allowed (39.3) |
| 8.3 | Unchanged: no media before Open Letter |
| 9.1, 32.8 | Sound turns on with the Open Letter tap (39.1); Sound On is no longer needed, mute stays |
| 8.1, 32.1 | The sealed screen is the Theme_Envelope (38.1) |
| 24.3 | The manifest check also verifies Template_Kind, Animated_Card durations and the occasion mapping |
| Product rule "Sound starts off" | Replaced by 39.1 |
| Product rule "no gore" | Replaced by 39.3 |

Existing Cards with removed occasions are deleted; the App is in development (team decision 2026-12-01).
## Assumptions and Reversible Decisions

| ID | Decision or assumption | Default | Reversal cost | Verify before committing |
|----|------------------------|---------|---------------|--------------------------|
| A1 | Hosting on a Vercel-style free tier with Next.js (TypeScript) | Vercel Hobby | Medium | Current function body, duration, memory, bundle size, bandwidth, cron limits |
| A2 | Private object storage with signed uploads and signed or proxied reads | Supabase Storage (private bucket, signed upload URLs, server-issued signed read URLs), behind a storage interface. Alternatives: Vercel Blob, Cloudflare R2 | Medium | Free storage (1 GB), egress (5 GB shared), max object size (50 MB on Free), signed-upload support |
| A3 | Database | Supabase Postgres (Free plan) via the Supavisor transaction pooler, with Drizzle ORM and drizzle-kit migrations. Local development uses PGlite with no credentials | Medium | Free size (500 MB), pooler mode and prepared-statement support, direct-connection IP version for migrations, pausing after 1 week of inactivity, 2 active free projects |
| A4 | Rate-limit and idempotency store | Database table or a free key-value store | Low | Free request quota |
| A5 | Media processing location | Decided in `design.md` among size-bounded function, free worker, or local/CI | Medium | ffmpeg-static binary size against function bundle limit; run time for a Max_Upload_Bytes file |
| A6 | Allowed_Formats | MP4 (H.264/AAC), WebM (VP9 or AV1/Opus) | Low | Playback on iOS Safari and Android Chrome |
| A7 | Max_Upload_Bytes | 25 MB per clip | Low | Storage, processing time, and mobile upload practicality |
| A8 | Audio thresholds | Peak_Cap -1.5 dBTP; Short_Term_Limit -14 LUFS short-term; Scare_Clip integrated loudness at most the Greeting_Clip value plus 0 LU; Greeting_Clip target about -23 LUFS | Low | Test against Loud_Fixture and Template; document measured results |
| A9 | Email fallback when audio cannot be enforced | Strip audio and mark clip silent | Low | Confirm in design |
| A10 | Email provider | Brevo (API or SMTP) behind Email_Adapter; mock default | Low | Current free daily limit, sender or domain verification, test-recipient restrictions |
| A11 | Fonts | OFL-licensed horror display font and readable sans font, chosen in design | Low | License text and attribution |
| A12 | Bundled clip pair | Original or redistribution-licensed pair chosen in design | Low | License record in attributions |
| A13 | Abandoned-upload age | 24 hours | Low | Cron frequency |
| A14 | Idempotency window for email | 10 minutes per Card and recipient | Low | None |
| A15 | Expired-card metadata retention | Token, publish time, Expiry_Time, expired flag; kept indefinitely because each row holds no personal data | Low | Revisit if storage limit nears |
| A16 | Judge_Demo switch | Environment variable `DEMO_ENABLED` (`true` by default) | Low | Document in `docs/DEPLOYMENT.md` |
| A17 | Time source | Server clock abstraction with test override via environment variable in non-production only | Low | Confirm override is unavailable in production |
| A18 | Free-project pause mitigation | The daily Cleanup_Job cron also runs a small database read, and the team checks the project is active before judging. Supabase may still pause an inactive project, so this lowers the risk and does not remove it | Low | Confirm in the Supabase dashboard that the project is active on the first day of judging; move to a paid plan if the demo must be guaranteed |
| A19 | Mood in the URL | `/create?mood=dread`; a missing or unknown value means `wish`. The query holds no personal data (15.2) | Low | None |
| A20 | Template clip sources | Pexels, Pixabay or Mixkit clips, or FFmpeg-generated originals, each re-encoded to MP4 H.264 + AAC | Low | License page of each source at download time, recorded in `docs/ATTRIBUTIONS.md` |
| A21 | Wish fonts | Playfair Display and Dancing Script (OFL-1.1), self-hosted | Low | License text |

Limit values in A1 to A3, A5, and A10 are placeholders until verified against current official documentation, with date and URL recorded in `docs/DEPLOYMENT.md` as required by criterion 14.3.

## Traceability Map

| Area | Requirements | Primary verification (see Requirement 27) |
|------|--------------|-------------------------------------------|
| Create and edit | 1, 2, 3, 22 | 27.3, 27.4 |
| Preview and timeline | 4, 5, 6 | 27.3, 27.5 |
| Recipient experience | 8, 9, 10 | 27.3, 27.7 |
| Media and audio | 11, 12, 13, 14, 24 | 27.4, 27.6 |
| Links, expiry, cleanup | 15, 16, 17 | 27.9 |
| Judge demo | 18 | 27.10 |
| Email | 19, 20, 21 | 27.8 |
| Platform and docs | 23, 25, 26, 28 | 27.1, 27.2 |
| Cinematic backdrop (retired) | 29 | `e2e/backdrop.spec.ts`, `tests/backdrop-machine.test.ts` |
| Wish and Dread moods | 30, 31, 32, 33, 34 | Task 15 checks in `tasks.md` |
| Occasion themes, animated cards, card fly-in | 35 to 40 | Task 16 checks |
