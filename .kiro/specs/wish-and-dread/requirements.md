# Requirements Document

## Introduction

Wish & Dread ("A little wish. A little terror.") is an accountless web app for the Kiroween 2026 hackathon, Costume Contest category. A sender turns a celebration (Christmas, Halloween, a congratulation, or any custom occasion; see 35.1) into a short personalized horror greeting. The recipient opens a sealed letter, watches a normal greeting, performs a small Ritual (Requirement 41), is cut into a moderate jumpscare, and then reads a sincere final message. Horror comes from timing and atmosphere, with no strobes and no graphic gore.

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
- **Timed_Duration**: The fixed playback time of a Card (redefined 2026-12-01, Requirement 41). Wish: the greeting duration (Greeting_Clip or Animated_Card letter) plus `RITUAL.rewardMs`. Dread: the greeting duration plus `RITUAL.fakeoutMs` plus the scare, where the scare is the Scare_Clip duration plus `LIMITS.transitionAddedMs` for a video Template, or `card.transitionMs` for an Animated_Card. The time the Recipient takes to perform the Ritual is user-paced and is not counted, because nothing plays while the Player waits. The Final_Card is excluded.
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
2. THE Creator SHALL offer the built-in occasions listed in 35.1 (Christmas, Halloween and Congrats) and a custom occasion text field ("Something else"). (Changed 2026-12-01. The original list was birthday, anniversary, graduation, ceremony and job offer.)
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
2. THE Judge_Demo SHALL play the Christmas Dread Animated_Card with the judges' letter (Requirement 44) and SHALL follow the same Recipient flow as Recipient_View, including the Ritual. (Changed 2026-12-01. The original text was "SHALL use Template assets and a sample greeting".)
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
5. THE `docs/DEMO_SCRIPT.md` file SHALL provide a timed shot list under 3 minutes that shows the working product within the first 15 seconds, tells one Christmas greeting story (changed 2026-12-01; was an anniversary story), shows the Kiro spec and Hook on screen, uses licensed audio and visuals, and includes an English subtitles plan.
6. THE project SHALL treat public posting, domain purchase, YouTube upload, and final Devpost submission as actions that require team authorization, and SHALL prepare materials only.
7. THE documentation SHALL use short English Markdown, Mermaid diagrams, tables, and real commands, and SHALL link each fact to its source of truth.

### Requirement 27: Verification

**User Story:** As a project owner, I want required scenarios verified and recorded, so that completion claims are backed by evidence.

#### Acceptance Criteria

1. THE project SHALL pass build, lint, and type checks, and focused automated tests for duration enforcement, expiration, audio limits, and email idempotency.
2. THE project SHALL record manual or automated browser runs at a Mobile_Viewport and at a desktop viewport, and in WebKit where available, naming what was and was not tested.
3. THE project SHALL verify the story scenario in `e2e/story.spec.ts` with the Congrats Dread video Template: bundled clips, personal text, dragged Overlay_Text, Jumpscare preview, publish, opening in a separate browser session, mobile typography and placement, scene order including the Ritual, untimed final message, "Prank someone else", and fresh playback on reopen. (Changed 2026-12-01. This was the anniversary scenario in `e2e/anniversary.spec.ts`.)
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

1. WHEN a visitor loads `/`, THE App SHALL show the Wish_Look with a "Create a card" button, the Spider_Lure, a small hint reading "Pull me down, bro." (changed 2026-12-04, was "psst… don't pull the spider"; the header has no create button), and no media playback or sound.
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
8. WHILE the Mood is `dread`, THE Creator SHALL drop one small creature (spider, skull, bat and ghost in turn) from just below each typed letter in a text field, with nothing for spaces, at most 4 per input event and at most 18 on screen.
9. THE creatures SHALL be decorative: hidden from assistive technology, taking no pointer input, covering no field text, and causing no horizontal scrolling on a Mobile_Viewport.
10. WHERE Reduced_Motion is active, THE Creator SHALL drop no creatures.

### Requirement 32: Recipient flow in each mood

**User Story:** As a Recipient, I want every card to arrive looking harmless, so that a Dread card still surprises me.

#### Acceptance Criteria

1. THE Recipient_View SHALL show the same Envelope, wording, page title and social preview metadata for both Moods, so that nothing reveals the Mood before Open Letter.
2. THE Recipient_View SHALL not ask the Recipient to choose a Mood.
3. WHEN the Recipient opens a Wish Card, THE Player SHALL play the greeting with Overlay_Text in the Wish_Look, then the Ritual and its Reward (41.4), and then show the Final_Card in the Wish_Look, with no scare transition and no Scare_Clip. (Changed 2026-12-01: the Ritual sits between the greeting and the ending.)
4. WHEN the Recipient opens a Dread Card, THE Player SHALL play the greeting in the Wish_Look, then the Ritual with its Fake_Out and second control (41.5), then start the scare inside the second gesture (41.6), and show the Final_Card in the Dread_Look. (Changed 2026-12-01. The original text ran the Unmasking during the transition at the end of the greeting. With a Ritual, the mood change happens inside the cut at the second gesture, so the Ritual screen looks the same in both Moods, 41.3.)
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

Each occasion now has its own look in both moods. There are three occasions (Christmas, Halloween, Congrats) plus Something else, which uses the Congrats theme. Each occasion has one Wish Template and one Dread Template. A Template is either a video pair or an animated card drawn in the browser. These requirements replace Requirement 34 and change the sound and gore rules (Requirement 39). Christmas and Halloween are animated cards in both moods and Congrats is a video pair in both moods, so both Template kinds stay covered.

Anniversary and Birthday were removed on 2026-12-01 so the team can polish fewer occasions (team decision). Their criteria below are kept for traceability and marked.

#### Glossary additions

- **Occasion_Theme**: One of `christmas`, `halloween`, `congrats`. `custom` ("Something else") uses the `congrats` theme. Congrats celebrates any new achievement in a cheerful way, not only a graduation. (Changed 2026-12-01: `anniversary` and `birthday` were removed.)
- **Template_Kind**: `video` (a Greeting_Clip, plus a Scare_Clip in Dread) or `card` (an Animated_Card).
- **Animated_Card**: A letter on cream or white paper with occasion decoration, animated in the browser with the Sender's opening text. It has no video file.
- **Burn_Transform**: In a Dread Animated_Card, after the Ritual: the Card_Jumpscare lunges, the opening text bleeds into the Ghost_Text, the paper burns in spreading patches with glowing edges until it is black, and then the dark letter shows the Ghost_Text in blood (order changed 2026-12-01, 36.3).
- **Card_Jumpscare**: A stylized face or ghost that lunges toward the screen with a sound, about 1 second long, inside the Burn_Transform. The Halloween Dread card uses a menacing carved jack-o'-lantern photographed in the dark.
- **Card_Fly_In**: For a video Template, the card rises out of the opened envelope and flies toward the screen until it fills the view, then the video plays inside the card frame.
- **Theme_Envelope**: The sealed envelope drawn for one Occasion_Theme. The Wish and Dread Templates of an occasion share it.
- **Envelope_Hint**: A subtle invitation to open: the envelope wiggles once, the seal glints once, and a short line reads "Break the seal to open".

### Requirement 35: Occasion themes

**User Story:** As a Sender, I want each occasion to look like itself in both moods, so that a Christmas card feels like Christmas and its dark side feels like a dark Christmas.

#### Acceptance Criteria

1. THE Creator SHALL offer the occasions Christmas, Halloween, Congrats and Something else (custom, which uses the Congrats theme), and SHALL no longer offer Anniversary, Birthday, Graduation, Ceremony or Job offer. (Changed 2026-12-01: Anniversary and Birthday were removed to polish fewer occasions, team decision.)
2. THE App SHALL ship, for every Occasion_Theme, one Wish Template and one Dread Template, six Templates in total. (Changed 2026-12-01: was ten.)
3. WHEN the Sender selects an occasion, THE Creator SHALL select that occasion's Template for the current Mood. For a video Template the Sender MAY replace each clip with an Upload, as in 2.2. For an Animated_Card Template the card is one piece: the Sender keeps the card or replaces it with uploaded clips (the greeting in Wish, both clips in Dread).
4. THE App SHALL use these Template_Kinds:

| Occasion | Wish | Dread |
|---|---|---|
| Christmas | card | card |
| Halloween | card (cute: smiling pumpkins, small friendly ghosts) | card (dark: a carved jack-o'-lantern as the Card_Jumpscare, then a dark letter) |
| Congrats | video (confetti, cheerful) | video |

(Changed 2026-12-01: the Anniversary and Birthday rows were removed, and the Halloween Dread Template changed from a video to an Animated_Card.)

5. THE Creator SHALL fill default opening text and final message for each occasion in the voice of the Mood.
6. THE Template_Manifest SHALL record, for every Template, the occasion, Mood, Template_Kind, label, durations, license and source.

### Requirement 36: Animated card Templates

**User Story:** As a Recipient, I want a card that comes alive on screen, so that it feels like a real letter even without a video.

#### Acceptance Criteria

1. WHEN an Animated_Card plays, THE Player SHALL draw the letter on cream or white paper with the occasion decoration (for example falling snow and a fir tree for Christmas, cute pumpkins and ghosts for Halloween Wish) and the Overlay_Text in the Sender's style.
2. THE Template_Manifest SHALL give each Animated_Card letter a fixed duration of 6 s (`card.durationMs = 6000` for all four card Templates), and THE App SHALL count it as the greeting duration in the Timed_Duration. (Changed 2026-12-01: one fixed length for every letter.)
3. WHEN a Dread Animated_Card plays, THE Player SHALL start with the same letter as the Wish card of that occasion, then run the Ritual (Requirement 41), and after the second ritual gesture SHALL run, in this order: the Card_Jumpscare within 1.5 s of the second gesture, the bleed (the words turn into the Ghost_Text, Requirement 42), the burn to black, and the dark letter showing the Ghost_Text; then it SHALL show the Final_Card. (Changed 2026-12-01: the original order was bleed, burn, Card_Jumpscare, dark letter, with no Ritual.)
4. THE Burn_Transform SHALL, after the Card_Jumpscare, make the text bleed, then spread the burn across the paper in irregular patches with glowing edges until the whole letter is black, and THE Player SHALL keep the mood dark and ominous afterward.
5. THE Player SHALL count the bleed, the Card_Jumpscare, the burn and the dark letter together as `card.transitionMs` in the Timed_Duration; the new order does not change that total.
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

1. THE landing page SHALL show three occasion banners: Christmas as one wide banner, then Halloween and Congrats in one row of two. (Changed 2026-12-01: was five banners led by Anniversary.)
2. (Retired 2026-12-01: the Anniversary and Birthday banners are removed with their occasions.) THE Anniversary and Birthday banners SHALL keep their current Wish and Dread pictures and their nightfall transform.
3. THE Christmas, Halloween and Congrats banners SHALL each have a new Wish picture and a Dread twin with the same composition, and SHALL use the same nightfall transform.
4. THE occasion chips SHALL list the three occasions (Christmas, Halloween, Congrats) and Something else. (Changed 2026-12-01: was five occasions.)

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

### Requirements 41 to 44: Rituals, ghost text, the haunted creator and the judges' letter (added 2026-12-01)

Every card now asks the Recipient to do one small thing between the greeting and the ending: unwrap a gift, knock on a door, or pull a party popper. In a Wish card the gesture earns a warm Reward. In a Dread card the gesture seems to do nothing, the Recipient tries again, and the scare starts on that second try. Until the first gesture, both moods look exactly the same. Dread cards also carry a Ghost_Text, a dark twin of the opening text that appears only during the scare. The Dread Creator wears its own haunted costume, and the judge demo becomes a letter to the judges.

#### Glossary additions

- **Ritual**: The short interactive step between the greeting and the ending. The Player waits for the Recipient and plays no media while it waits.
- **Ritual_Kind**: `unwrap` (Christmas: drag to tear the gift paper, or tap), `knock` (Halloween: knock on a door `RITUAL.knocks` times) or `popper` (Congrats and Something else: drag the popper string down, or tap). `ritualFor(theme)` in `lib/rituals.ts` maps the Occasion_Theme to it.
- **Reward**: In a Wish card, the warm moment after the gesture, lasting `RITUAL.rewardMs`: golden light from the open gift (Christmas), a friendly ghost with a candy basket saying "Trick or treat!" (Halloween), or confetti (Congrats).
- **Fake_Out**: In a Dread card, the letdown after the first gesture, lasting `RITUAL.fakeoutMs`: the box lid opens on darkness (Christmas), the door creaks open on an empty hallway (Halloween), or the popper fizzles "pfft" and one streamer droops (Congrats). A second control follows.
- **Ghost_Text**: The dark twin of the opening text, built by fixed rules from the opening text, the Occasion_Theme and the recipient name (`ghostTwin` in `lib/cards/ghost.ts`).
- **Hold_To_Seal**: The Dread Creator's publish control. The Sender presses and holds it for `CREATOR.holdToSealMs` to seal and publish the card.

### Requirement 41: Rituals

**User Story:** As a Recipient, I want to do something small to finish the card, so that the ending feels like it happened because of me.

#### Acceptance Criteria

1. WHEN the greeting (Greeting_Clip or Animated_Card letter) ends, THE Player SHALL show the Ritual of the Card's Occasion_Theme inside the stage, above the frozen video or the resting letter and below the Player controls, and SHALL play no media while it waits for the Recipient.
2. THE App SHALL choose the Ritual_Kind from the Occasion_Theme: `unwrap` for Christmas, `knock` for Halloween, and `popper` for Congrats and Something else.
3. WHILE the Recipient has not made the first gesture, THE Ritual SHALL render the same markup and the same text for the Wish and Dread Cards of an occasion, with no mood attribute and no mood-dependent text.
4. WHEN the Recipient completes the gesture of a Wish Card, THE Player SHALL show the Reward for `RITUAL.rewardMs` and then show the Final_Card.
5. WHEN the Recipient completes the first gesture of a Dread Card, THE Player SHALL show the Fake_Out for `RITUAL.fakeoutMs`, then show a second control labeled "Look inside" (Christmas), "Close the door" (Halloween) or "Pull it again" (Congrats), and SHALL move focus to it.
6. WHEN the Recipient activates the second control, THE Player SHALL start the scare inside that control's event handler (the Scare_Clip for a video Template, the bleed for an Animated_Card), so that mobile browsers allow playback with sound.
7. WHEN the Ritual appears, THE Player SHALL move focus to the main ritual control, which SHALL be at least 44 px tall and have an English accessible name ("Unwrap the gift", "Knock on the door" or "Pull the popper").
8. THE Ritual SHALL count a click, a tap, Enter or Space on its main control as one gesture, so that every drag has a click and keyboard alternative (22.3). For `knock`, each activation is one knock.
9. WHEN the Recipient drags a ritual control, THE Ritual SHALL complete the gesture only when the pointer is released past `RITUAL.dragThresholdPx`, SHALL spring back after a shorter drag, and SHALL not count a completed drag a second time through the click that follows it.
10. WHEN the Recipient has not acted for `RITUAL.hintAfterMs` at the first gesture or at the second control, THE Ritual SHALL show a short English hint.
11. THE Ritual SHALL announce progress in an English live region, for example "Knock 2 of 3." and "The gift is open.".
12. WHILE the Ritual is shown, THE Player SHALL keep Mute and Skip to Message visible and usable, and Skip to Message SHALL go straight to the Final_Card (9.5).
13. WHERE Reduced_Motion is active, THE Ritual SHALL keep the same steps and SHALL use opacity-only changes.
14. THE Ritual SHALL follow the Card's occasion, also when the Sender replaced the Template clips with Uploads.
15. WHEN the Sender runs the Jumpscare preview, THE Player SHALL skip the Ritual and start at the scare. The Full preview SHALL include the Ritual (32.9).
16. THE Ritual, the Reward and the Fake_Out SHALL contain no flashing that exceeds three flashes in any one-second period (5.7), and their sound effects SHALL each be under 3 s and stay within the Peak_Cap and the Short_Term_Limit (39.2).
17. THE App SHALL add `RITUAL.rewardMs` (Wish) or `RITUAL.fakeoutMs` (Dread) to the Timed_Duration and SHALL not count the time the Recipient takes to act (Glossary: Timed_Duration).
18. THE server, the Creator duration display and the manifest check script SHALL compute the same Timed_Duration for the same Template and Slots.

### Requirement 42: Ghost_Text

**User Story:** As a Sender of a Dread card, I want my sweet words to turn sinister during the scare, so that the twist feels personal.

#### Acceptance Criteria

1. THE App SHALL build the Ghost_Text with `ghostTwin(text, theme, recipientName)` in `lib/cards/ghost.ts`, a pure rule-based function that uses no AI service and no network call (28.2).
2. THE `ghostTwin` function SHALL be deterministic: the same opening text, Occasion_Theme and recipient name SHALL always give the same Ghost_Text.
3. THE Ghost_Text SHALL keep the recipient name, SHALL never be empty, and SHALL be no longer than the opening text limit (`TEXT_LIMITS.openingText`).
4. THE Ghost_Text SHALL be in English and SHALL stay within the gore rule in 39.3.
5. WHILE the Mood is `dread`, THE Creator SHALL show the Ghost_Text under the opening text field and SHALL update it when the opening text, the occasion or the recipient name changes.
6. WHEN a Dread Animated_Card plays after the second ritual gesture, THE Player SHALL turn the opening text into the Ghost_Text in the bleed and SHALL show the Ghost_Text in blood on the dark letter.
7. THE App SHALL show the Ghost_Text nowhere else: never before Open Letter, never in the Envelope, the email, the page title or the Link_Preview_Image, and never in a Wish Card.
8. THE App SHALL derive the Ghost_Text from the stored Card fields when it is needed and SHALL add no database column for it.

### Requirement 43: Haunted Dread Creator

**User Story:** As a Sender planning a scare, I want the Creator itself to feel haunted, so that making the card is part of the fun.

#### Acceptance Criteria

1. WHILE the Mood is `dread`, THE Creator SHALL publish through Hold_To_Seal: the Sender presses and holds the publish control for `CREATOR.holdToSealMs`, and a progress ring around it fills from wax color to blood red.
2. IF the Sender releases the publish control before `CREATOR.holdToSealMs`, THEN THE Creator SHALL empty the ring, SHALL not publish, and SHALL show "Keep holding to seal".
3. WHEN the Sender clicks the publish control again within 3 s of "Keep holding to seal", THE Creator SHALL publish, so that holding is never required (22.3).
4. WHEN the Sender activates the publish control with Enter or Space, THE Creator SHALL publish at once.
5. THE publish control SHALL keep the accessible name "Seal & publish" in every state.
6. WHILE the Mood is `dread`, THE Creator SHALL show a spider cursor, and the Overlay_Text drag handle SHALL keep its grab cursor.
7. WHILE a text field has focus in the Dread Creator, THE Creator SHALL show ink bleeding from that field as a decorative effect hidden from assistive technology.
8. THE Dread Creator SHALL frame the Preview in a decorative cracked-phone frame that is hidden from assistive technology and does not change the Video_Frame (3.5).
9. WHILE the Mood is `dread`, THE Creator SHALL word its errors in the Dread voice, and each error SHALL still name the cause and the next step in English (22.5).
10. THE Dread Creator SHALL render without horizontal scrolling at 360 px (22.1).
11. WHERE Reduced_Motion is active, THE Dread Creator SHALL keep the cursor, the ink and the frame static. The Hold_To_Seal ring still shows progress.
12. WHILE the Mood is `wish`, THE Creator SHALL keep its current publish button, cursor and error wording, with no Hold_To_Seal.

### Requirement 44: The judges' letter

**User Story:** As a judge, I want the demo to be a letter written to me, so that I see the whole costume in about a minute.

#### Acceptance Criteria

1. WHILE the Demo_Switch is on, THE Judge_Demo at `/demo` SHALL play the Christmas Dread Animated_Card addressed "For the Kiroween judges" from "the Wish & Dread team".
2. THE Judge_Demo opening text SHALL be "Merry Kiroween, judges!", and its final message SHALL be a sincere thank-you to the judges.
3. THE Judge_Demo SHALL follow the Envelope rules of every Card: the Christmas Theme_Envelope with twist-free wording, page title and metadata (8.2, 8.11, 38.1).
4. THE Judge_Demo SHALL include the unwrap Ritual with its Fake_Out and second control, followed by the Card_Jumpscare, the bleed into the Ghost_Text, the burn and the dark letter (36.3, 42.6).
5. THE Judge_Demo SHALL create no Card row, SHALL accept no Upload (18.3), and SHALL ignore the Expiry_Time (18.4).
6. THE Judge_Demo SHALL be controlled only by `DEMO_ENABLED` (18.5, 18.6).

#### Criteria changed by Requirements 41 to 44

| Criterion | Change |
|---|---|
| Glossary: Timed_Duration | Adds the fixed ritual time; the Recipient's own time is not counted (41.17) |
| 1.2, 35.1, 40.4 | Occasions are Christmas, Halloween, Congrats and Something else; Anniversary and Birthday are removed |
| 4.2, 32.9 | The Full preview includes the Ritual; the Jumpscare preview skips it (41.15) |
| 5.1, 8.4 | The scare no longer starts when the greeting ends; it starts inside the second ritual gesture (41.6) |
| 5.2 | The atmosphere change happens inside the cut at the second gesture; the overlay on the greeting tail does not run when a Ritual is set (41.3) |
| 6.1, 31.5, 32.5 | The Timed_Duration follows the Glossary formula (41.17, 41.18) |
| 9.2 | Mute and Skip to Message also stay visible during the Ritual (41.12) |
| 18.2 | Judge_Demo plays the judges' letter, a Christmas Dread Animated_Card (44) |
| 22.3 | Every ritual drag has a click and keyboard alternative (41.8); Hold_To_Seal has click and keyboard alternatives (43.3, 43.4) |
| 24.3, 34.3 | The manifest check computes the Timed_Duration the same way as the server (41.18) |
| 26.5 | The demo video tells one Christmas greeting story |
| 27.3 | The story scenario uses the Congrats Dread video Template, in `e2e/story.spec.ts` |
| 32.3, 32.4 | A Ritual sits between the greeting and the ending |
| 35.2, 35.4 | Six Templates; the Halloween Dread Template is an Animated_Card with a carved jack-o'-lantern scare |
| 36.2 | Every Animated_Card letter lasts 6 s |
| 36.3, 36.4, 36.5 | The Dread card runs after the Ritual in the order Card_Jumpscare, bleed, burn, dark letter; the bleed and the dark letter show the Ghost_Text (42.6); the total stays `card.transitionMs` |
| 40.1, 40.2 | Three banners: Christmas wide, then Halloween and Congrats; 40.2 is retired |
| 10.4, 10.5, 32.6, 32.7 | Unchanged: exactly one onward action per Mood |

### Requirements 45 to 48: Spirit board and Hand_Scare (added 2026-12-02)

A Dread card no longer plays the Dread Template clips or a Dread Ritual. The envelope refuses to open, a spirit board slides onto the table, and the Recipient must spell the Sender's secret word. A wrong letter, or the whole word right, ends in the same scare: a severed hand bursts out of the envelope and slams its palm on the screen. Wish cards are unchanged. The team relaxed the safety rules for this scare and kept two limits (Requirement 48).

#### Glossary additions

- **Spirit_Board**: The Dread board of letters A to Z with a planchette, shown under the refused envelope. Our own design; the UI and docs say "spirit board" and never use a trademarked board name.
- **Spirit_Word**: The secret word the Recipient must spell: 3 to 12 letters A to Z after normalizing (trim, strip diacritics including Đ/đ to D, uppercase, drop everything outside A to Z). Stored in `cards.spirit_word`.
- **Spirit_Clue**: The Sender's hint shown on the Spirit_Board, at most `SPIRIT.clueMaxChars` (80) characters. Stored in `cards.spirit_clue`.
- **Planchette**: The pointer the Recipient moves over the letters. It is "possessed": about every `SPIRIT.driftEveryMs` it drifts by itself toward a wrong letter.
- **Hand_Scare**: The scare of a Dread card: a 3D severed hand bursts from the envelope, crawls at the camera, leaps and slams its palm on the screen. Kind `wrong` after a wrong letter, kind `tooEasy` after the whole word is spelled right.

### Requirement 45: Spirit board

**User Story:** As a Sender of a Dread card, I want the Recipient to spell a secret word to open my letter, so that the scare feels like a trap they walked into.

#### Acceptance Criteria

1. WHILE the Mood is `dread`, THE App SHALL accept an optional Spirit_Word and an optional Spirit_Clue at publish, and SHALL store the normalized Spirit_Word and the Spirit_Clue on the Card.
2. IF a non-blank Spirit_Word does not normalize to 3 to 12 letters A to Z, THEN THE App SHALL reject publishing with the English error "The secret word needs 3 to 12 letters (A to Z)." and SHALL create no Card.
3. IF the Spirit_Clue is longer than 80 characters, THEN THE App SHALL reject publishing with an English error that states the limit.
4. IF a Wish Card carries a non-blank Spirit_Word or Spirit_Clue, THEN THE App SHALL reject publishing with an English error that says a Wish card has no spirit board and names the next step.
5. WHEN the Spirit_Word is blank, THE App SHALL use the sender display name normalized, if it gives 3 to 12 letters and the Card is not an Anonymous_Card, and otherwise "BOO".
6. WHEN the Spirit_Clue is blank, THE App SHALL use "Spell the name of the one who sent this." if the Spirit_Word came from the sender name, and otherwise "The spirits want a word.".
7. THE App SHALL give the Player `spirit: { word, clue }` for every Dread Card, including Cards published before this requirement (default rule from 45.5 and 45.6), and `spirit: null` for every Wish Card.
8. WHEN the Recipient activates Open Letter on a Dread Card, THE Player SHALL show the envelope refusing to open (the seal holds, the envelope shudders, a candle gutters), then the Spirit_Board with the Spirit_Clue and the text "The letter opens only when the spirits spell the word."
9. THE Spirit_Board SHALL select a letter when the Planchette rests on it for `SPIRIT.dwellMs`, when the Recipient taps or clicks the letter, or when the Recipient types it on a keyboard, so that the drag has a click and keyboard alternative (22.3).
10. WHILE the Spirit_Board waits, THE Planchette SHALL drift by itself toward a wrong letter about every `SPIRIT.driftEveryMs`, with rising whispers and leaning candles.
11. THE Spirit_Word and the Spirit_Clue SHALL never appear in a URL, the Envelope, the email, the page title or the Link_Preview_Image, and SHALL be cleared with the other message fields when the Card expires (16.5, 17.1).
12. THE Judge_Demo SHALL use the Spirit_Word "KIRO" and the Spirit_Clue "Spell the name of the spirit who helped build this.".

### Requirement 46: Hand_Scare

**User Story:** As a Sender of a Dread card, I want a scare that genuinely frightens, so that the prank lands.

#### Acceptance Criteria

1. WHEN the Hand_Scare starts, THE Player SHALL show a full-viewport overlay in which a realistic severed hand bursts out of the envelope, crawls fast toward the camera, pauses, leaps and slams its palm on the screen.
2. WHEN the palm hits, THE Player SHALL crack the glass from the palm, smear a bloody handprint down the screen, shake the screen, and play a slam and a scream.
3. WHEN the impact ends, THE Player SHALL black out and then show the blood text "Wrong, {name}." (kind `wrong`) or "Did you really think it would be that easy, {name}?" (kind `tooEasy`), with the Ghost_Text below (42.6).
4. THE Player SHALL load the hand model, textures and shaders while the Spirit_Board is shown, so the Hand_Scare starts without a visible load.
5. IF WebGL is missing or fails, THEN THE Player SHALL show a 2D Hand_Scare with the same timing and the same impact.
6. THE hand model, textures and sounds SHALL have licenses that allow redistribution and SHALL be listed in the asset attributions (24.6).

### Requirement 47: Dread flow and its outcomes

**User Story:** As a Recipient of a Dread card, I want my choice on the board to matter, so that the scare feels caused by me.

#### Acceptance Criteria

1. THE Dread Card SHALL play in this order: the Envelope (identical to the Wish Envelope of the occasion, 32.1), Open Letter, the refusal, the Spirit_Board, then one of two outcomes, then the after-scare buttons, then the Final_Card.
2. WHEN the Recipient selects a wrong letter, THE Player SHALL slam the Planchette, put out the candles, stay silent for `SPIRIT.silenceBeforeScareMs`, and then start the Hand_Scare of kind `wrong`.
3. WHEN the Recipient spells the whole Spirit_Word, THE Player SHALL crack the seal, open the envelope, show the letter rising with the opening text for `SPIRIT.tooEasyHoldMs`, and then start the Hand_Scare of kind `tooEasy`.
4. WHEN the Hand_Scare message shows after kind `wrong`, THE Player SHALL offer "Try again" (back to the Spirit_Board; the next Hand_Scare runs faster) and "Read the letter" (the Final_Card).
5. WHEN the Hand_Scare message shows after kind `tooEasy`, THE Player SHALL offer only "Read the letter".
6. THE Dread Card SHALL no longer play its Template clips or a Dread Ritual. The Card keeps its stored Slots, and the server still validates them and applies the 30-second rule exactly as before (6.1 to 6.3), so publishing is unchanged.
7. THE Final_Card SHALL keep exactly one onward action, "Prank someone else" (32.7).
8. THE Wish Card flow SHALL stay unchanged, including its Ritual and Reward (41.4).

### Requirement 48: Relaxed scare safety

**User Story:** As the team, we want a scare that is truly frightening, while keeping the two limits that protect people from real harm.

#### Acceptance Criteria

1. THE Hand_Scare MAY show a severed hand, stitches and wet blood, a hard screen shake and a loud slam and scream (team decision 2026-12-02). This replaces the "stylized, no gore" wording of 5.8 and 39.3 for the Hand_Scare only.
2. WHILE the Hand_Scare runs (from the leap to the blackout), THE Player MAY hide Skip to Message and Mute. Both SHALL be visible again with the after-scare buttons and everywhere else in the flow (9.2, 41.12).
3. THE App SHALL keep the flash limit: no more than three flashes in any one-second period anywhere, including the impact and the blackout (5.7), because faster flashing can trigger photosensitive seizures.
4. THE App SHALL keep the audio limits: every sound, including the slam and the scream, SHALL stay within the Peak_Cap and the Short_Term_Limit in `AUDIO` (13.2, 13.4), because a louder digital signal can hurt hearing on headphones. Sounds MAY be as loud as these limits allow.
5. WHERE Reduced_Motion is active, THE Player SHALL keep the same steps and outcomes and SHALL replace the crawl, the leap and the shake with opacity-only changes.
6. THE Envelope, the email, the page title and the Link_Preview_Image SHALL still never reveal the twist or warn about the scare (8.2, 8.11, 19.6).

#### Criteria changed by Requirements 45 to 48

| Criterion | Change |
|---|---|
| 5.1, 5.4, 8.4, 32.4 | A Dread card no longer plays the Greeting_Clip, the Ritual or the Scare_Clip; it runs the Spirit_Board and the Hand_Scare (47.1) |
| 5.8, 39.3 | Gore is allowed in the Hand_Scare only: severed hand, stitches, wet blood (48.1) |
| 9.2, 41.12 | Skip and Mute may hide during the Hand_Scare, from the leap to the blackout (48.2) |
| 9.1, 39.1 | Unchanged: sound turns on with the Open Letter tap |
| 10.4, 32.7 | Unchanged: the Final_Card has exactly one action; "Try again" and "Read the letter" come before it (47.4, 47.5) |
| 16.5, 17.1 | The Spirit_Word and the Spirit_Clue are cleared on expiry like the other message fields (45.11) |
| 18.2, 44.4 | Judge_Demo runs the Spirit_Board with "KIRO" instead of the unwrap Fake_Out (45.12) |
| 41.5, 41.6 | Retired for Dread cards; the Wish Ritual and Reward stay (47.8) |
| 5.7, 13.2, 13.4 | Unchanged and kept on purpose (48.3, 48.4) |
| 6.1 to 6.3, 31.6 | Unchanged: Dread cards keep their Slots and the 30-second check (47.6) |

### Requirements 49 to 51: Gift box and card (added 2026-12-03)

The Recipient no longer gets an envelope. They get a gift box with a card on top. Before the first interaction the box and the card look exactly the same in Wish and Dread: a normal, beautiful gift. A Wish box opens into light and an occasion surprise. A Dread box stays locked: the view moves onto the lid, the wrapping paper peels away from a spirit board engraved in the lid, and the Recipient has three tries to spell the secret word. Every miss makes the room darker and the box angrier. These requirements replace the envelope, the sealed letter screen, the Wish Rituals and the refusal step of Requirement 47 (see the table at the end).

#### Glossary additions

- **Gift_Box**: The sealed screen of every Card: a wrapped box with a ribbon and a Box_Card on top, drawn for one Occasion_Theme. Something else uses the Congrats box.
- **Box_Card**: The card lying on the Gift_Box. It shows "For {recipient name}", the opening text and "From {sender name}", or "From someone who knows you" for an Anonymous_Card.
- **Box_Light**: The light level of the Player background, from 0 (black) to 1 (bright), held in the CSS variable `--box-light` on the Player root. Values live in `BOX` in `lib/config.ts`.
- **Lid_Board**: The Spirit_Board engraved in the lid of a Dread Gift_Box, shown after the wrapping paper peels away.
- **Miss**: One wrong letter on the Lid_Board. A Dread Card allows `SPIRIT.lives` (3) Misses per try.

### Requirement 49: Gift box and card

**User Story:** As a Recipient, I want a lovely gift box with a card on top, so that I want to open it without guessing what is inside.

#### Acceptance Criteria

1. WHEN a Recipient opens a valid Card_Link, THE Recipient_View SHALL show the Gift_Box of the Card's Occasion_Theme with the Box_Card on top and one control labeled "Open the box".
2. THE App SHALL provide one Gift_Box design for each Occasion_Theme (Christmas, Halloween, Congrats), and Something else SHALL use the Congrats Gift_Box.
3. WHILE the Recipient has not activated "Open the box", THE Gift_Box and the Box_Card SHALL render the same markup, the same text and the same look for the Wish and Dread Cards of an occasion, with no mood attribute and no mood-dependent text.
4. THE Box_Card SHALL show "For {recipient name}", the opening text, and "From {sender name}" or, for an Anonymous_Card, "From someone who knows you", and SHALL contain no jumpscare reference, no warning and no Ghost_Text (8.2, 19.4, 42.7).
5. WHILE the Gift_Box is closed, THE Player background SHALL show a neutral, slightly dark warm tone like street light at night (an amber glow from above fading into warm charcoal), with no street scene, at Box_Light `BOX.startLight` in both Moods.
6. THE "Open the box" control SHALL be at least 44 px tall, SHALL take focus when the Gift_Box appears, and SHALL work by click, tap, Enter and Space (22.2, 22.4).
7. THE Recipient_View SHALL start no media and no sound before the Recipient activates "Open the box", and that activation SHALL turn sound on as part of the same gesture (8.3, 39.1).
8. WHEN a Recipient reopens a valid Card_Link, THE Recipient_View SHALL start from a fresh, closed Gift_Box (8.8).
9. THE Gift_Box and the Box_Card SHALL fit a Mobile_Viewport without horizontal scrolling (22.1).
10. THE page title, the social preview metadata, the Link_Preview_Image and the email SHALL stay twist-free and identical for both Moods (8.11, 32.1, 33).

### Requirement 50: Wish box opening

**User Story:** As a Recipient of a Wish card, I want the box to open into light and a small surprise, so that the card ends warmly.

#### Acceptance Criteria

1. WHEN the Recipient activates "Open the box" on a Wish Card, THE Player SHALL lift the lid and let warm light spill out of the box.
2. WHILE the lid lifts, THE Player SHALL raise the Box_Light toward `BOX.openLight`, so the background brightens.
3. WHEN the lid is open, THE Player SHALL show the surprise of the occasion: snow, a warm glow and a small star for Christmas; candy and a small friendly ghost for Halloween; a confetti burst for Congrats and Something else.
4. WHEN the surprise has shown for `BOX.wishSurpriseMs`, THE Player SHALL show the Final_Card with its one action "Make your own card" (32.6).
5. THE Wish box opening SHALL contain no horror, no Ghost_Text and no Hand_Scare (31.2, 42.7).
6. WHILE the box opens, THE Player SHALL keep Mute and Skip to Message visible and usable, and Skip to Message SHALL go straight to the Final_Card (9.5).
7. THE box opening SHALL play short sound effects (the lid lifting, the surprise) within the Peak_Cap and the Short_Term_Limit (48.4).
8. WHERE Reduced_Motion is active, THE Player SHALL keep the same steps and SHALL use opacity-only changes.

### Requirement 51: Dread locked box

**User Story:** As a Sender of a Dread card, I want the box to stay locked until the Recipient spells my secret word, so that every mistake makes the trap tighter.

#### Acceptance Criteria

1. WHEN the Recipient activates "Open the box" on a Dread Card, THE Player SHALL show the lid refusing to lift (the box shudders and a lock clicks) for `BOX.lockedMs`.
2. WHEN the refusal ends, THE Player SHALL move the view down onto the lid until the lid fills the stage from above, and SHALL peel and burn away the wrapping paper on the lid to reveal the Lid_Board with the Spirit_Clue (45.6).
3. THE Lid_Board SHALL select letters as in 45.9 (resting the Planchette, a tap or click, or typing), so that the drag has a click and keyboard alternative (22.3).
4. THE Player SHALL give the Recipient `SPIRIT.lives` (3) Misses per try and SHALL show no lives indicator, no counter and no text that states the number of tries left.
5. WHEN the Recipient selects a wrong letter, THE Lid_Board SHALL reject that letter, SHALL keep the letters already spelled, and SHALL let play continue until the last Miss.
6. WHEN the first Miss happens, THE Player SHALL play a scratch from inside the box and a low thud, lower the Box_Light to `BOX.missLight[0]` (0.35), shake the box once, and make a few letters of the Box_Card text bleed.
7. WHEN the second Miss happens, THE Player SHALL play a louder rattle and knocking from inside the box, lower the Box_Light to `BOX.missLight[1]` (0.15), turn the ribbon blood red, and turn half of the Box_Card text into the Ghost_Text (42.1).
8. WHEN the third Miss happens, THE Player SHALL stay silent for `SPIRIT.silenceBeforeScareMs`, lower the Box_Light to `BOX.missLight[2]` (0.03), and then start the Hand_Scare of kind `wrong` bursting out of the box (46.1).
9. WHEN the Hand_Scare message shows after kind `wrong`, THE Player SHALL show "Wrong, {name}." with the Ghost_Text and offer "Try again" and "Read the letter" (46.3, 47.4).
10. WHEN the Recipient activates "Try again", THE Player SHALL return to the Lid_Board with no letters spelled, reset the Misses to 0 and the box to its look at 0 Misses, and run the next Hand_Scare faster.
11. WHEN the Recipient spells the whole Spirit_Word on any try, THE Player SHALL open the lock, lift the lid, show the Box_Card with the opening text for `SPIRIT.tooEasyHoldMs`, and then start the Hand_Scare of kind `tooEasy`, followed by "Did you really think it would be that easy, {name}?" and only "Read the letter" (46.3, 47.5).
12. THE Player SHALL announce each Miss reaction in an English live region (for example "Something moves inside the box.") without stating the number of tries left.
13. WHILE the refusal and the Lid_Board are shown, THE Player SHALL keep Mute and Skip to Message visible and usable, and MAY hide them only during the Hand_Scare (48.2).
14. THE Miss reactions SHALL contain no flashing that exceeds three flashes in any one-second period (48.3), and their sounds SHALL stay within the Peak_Cap and the Short_Term_Limit (48.4).
15. WHERE Reduced_Motion is active, THE Player SHALL keep the same steps, Misses and outcomes, and SHALL replace the camera move, the paper peel and the box shake with opacity-only changes (48.5).
16. WHEN the Sender runs the Jumpscare preview, THE Player SHALL start at the Hand_Scare of kind `wrong`, as before.

#### Criteria changed by Requirements 49 to 51

| Criterion | Change |
|---|---|
| 8.1, 8.2, 8.8, 8.11 | The sealed screen is the Gift_Box with the Box_Card (49.1, 49.4, 49.8); the twist-free wording rule stays |
| 8.3, 9.1, 39.1 | Nothing plays before "Open the box"; that tap turns sound on (49.7) |
| 8.4, 32.3 | A Wish Card opens the box into the occasion surprise and the Final_Card (50) |
| 32.1, 38.1 to 38.4 | Replaced: the Gift_Box of the occasion, identical for both Moods before the first interaction (49.2, 49.3); the Theme_Envelope, the Envelope_Hint, the rising letter and the Card_Fly_In from the envelope no longer run |
| 33, 38.5 | Unchanged: one Link_Preview_Image for all Cards (49.10) |
| 41.1 to 41.11, 41.13, 41.14 | Replaced for Wish Cards: the box opening is the gesture and the surprise is the Reward (50); the Ritual components are no longer played |
| 44.3, 44.4 | The judges' letter arrives in the Christmas Gift_Box and runs the Lid_Board with "KIRO" |
| 45.8, 47.1 | Replaced: the locked lid and the Lid_Board (51.1, 51.2) instead of the refusing envelope and the board sliding onto the table |
| 46.1 | The Hand_Scare bursts out of the box instead of the envelope |
| 47.2 | Replaced: a wrong letter is a Miss; only the third Miss starts the Hand_Scare (51.5 to 51.8) |
| 47.3 | Replaced: the lock opens and the lid lifts instead of the seal cracking (51.11) |
| 47.4 | "Try again" also resets the Misses (51.10) |
| 48.6 | The Gift_Box takes the Envelope's place in the twist-free rule |
| 6.1 to 6.3, 41.17, 41.18 | Unchanged: the server Timed_Duration formula and the 30-second check stay as before, so publishing is unchanged |
| 10.4, 32.6, 32.7 | Unchanged: exactly one onward action per Mood |

### Requirements 52 to 54: Wooden box and the lying demon (added 2026-12-03)

The paper gift box is replaced by a carved wooden box on a dark table lit by two candles, rendered in 3D. The card lies on the lid. Before the first tap the scene is identical in both Moods. A Wish box opens at once into a realistic surprise. A Dread box is locked: a key modal asks for a key the Recipient does not have, the Recipient summons a demon on the spirit board, and the demon spells the key backwards. Entering the demon's word as spelled is the trap. Every wrong answer ends in the Hand_Scare with only "Try again". The right key opens the box, and the hand attacks anyway. These requirements replace the gift box of Requirement 49, the lid board and the three tries of Requirement 51 (see the table at the end).

#### Glossary additions

- **Wood_Box**: The 3D carved wooden box of an Occasion_Theme, standing on the Candle_Table with the Box_Card lying on its lid. Christmas: dark walnut with carved fir branches, brass corners and red velvet lining. Halloween: black ebony with carved pumpkins and bats, rusted iron hinges and plum velvet lining. Congrats (and Something else): light oak with a carved laurel wreath, a gold inlay border and cream silk lining.
- **Candle_Table**: The dark wooden table seen from above at a slight angle and lit by two candles, shared by the Wood_Box and the Spirit_Board in every box and board scene.
- **Key_Modal**: The dialog of a Dread Card that asks for the key of the box. State `locked`: the key input is blurred and disabled and the only button is "Summon the demon". State `unlocked`: the key input is enabled and focused and the only button is "Open the box".
- **Demon_Spelling**: The phase in which the Planchette moves by itself and spells the Spirit_Word reversed, one letter at a time.
- **Board_Entry**: The phase after the Demon_Spelling in which the Recipient enters exactly N letters on the Spirit_Board, where N is the length of the Spirit_Word.

### Requirement 52: Wooden box on the candlelit table

**User Story:** As a Recipient, I want a real-looking carved wooden box on a candlelit table, so that the gift feels like a physical object I want to open.

#### Acceptance Criteria

1. WHEN a Recipient opens a valid Card_Link, THE Recipient_View SHALL show the Wood_Box of the Card's Occasion_Theme on the Candle_Table, with the Box_Card lying on its lid and one control labeled "Open the box".
2. THE App SHALL provide one Wood_Box design for each Occasion_Theme (Christmas, Halloween, Congrats), and Something else SHALL use the Congrats Wood_Box.
3. WHILE the Recipient has not activated "Open the box", THE Wood_Box, the Box_Card and the Candle_Table SHALL render the same markup, the same text, the same light and the same look for the Wish and Dread Cards of an occasion, with no mood attribute and no mood-dependent text.
4. THE Wood_Box SHALL use physically based wood materials (color, surface normal and roughness maps), metal fittings with metalness, and a velvet or silk lining with sheen, so that it reads as a photographed object and not as flat or plastic shapes.
5. THE Candle_Table SHALL light the scene with the two candles as warm, gently flickering key lights and a faint cool fill, and SHALL show soft shadows of the Wood_Box on the table.
6. THE Box_Card SHALL show "For {recipient name}", the opening text, and "From {sender name}" or, for an Anonymous_Card, "From someone who knows you", in an accessible DOM copy that stays readable on a Mobile_Viewport, and SHALL contain no jumpscare reference, no warning and no Ghost_Text (8.2, 19.4, 42.7).
7. THE "Open the box" control SHALL be at least 44 px tall, SHALL take focus when the Wood_Box appears, and SHALL work by click, tap, Enter and Space (22.2, 22.4).
8. THE Recipient_View SHALL start no media and no sound before the Recipient activates "Open the box", and that activation SHALL turn sound on as part of the same gesture (8.3, 39.1).
9. IF WebGL is missing or fails, THEN THE Player SHALL show a 2D Wood_Box built from a real photograph of a wooden box, with the same controls, text and steps.
10. THE Wood_Box textures and models SHALL have licenses that allow redistribution and SHALL be listed in the asset attributions (24.6).
11. WHEN a Recipient reopens a valid Card_Link, THE Recipient_View SHALL start from a fresh, closed Wood_Box (8.8).
12. THE Wood_Box scene SHALL fit a Mobile_Viewport without horizontal scrolling (22.1).
13. WHERE Reduced_Motion is active, THE Player SHALL keep the same steps and SHALL replace the lid swing and the candle flicker with opacity-only changes.

### Requirement 53: Wish opening

**User Story:** As a Recipient of a Wish card, I want the box to open at once into a believable surprise, so that the card ends warmly.

#### Acceptance Criteria

1. WHEN the Recipient activates "Open the box" on a Wish Card, THE Player SHALL swing the lid open on its hinges with a wood creak and let warm light spill out of the box.
2. WHILE the lid opens, THE Player SHALL raise the Box_Light toward `BOX.openLight`, so the room brightens.
3. WHEN the lid is open, THE Player SHALL show a realistic surprise of the occasion with physically believable motion (gravity, drag, depth): snowflakes with depth and a small star ornament for Christmas; wrapped candies tumbling and a small friendly sheet ghost for Halloween; paper confetti that curls and catches the light for Congrats and Something else.
4. WHEN the surprise has shown for `BOX.wishSurpriseMs`, THE Player SHALL show the Final_Card with its one action "Make your own card" (32.6).
5. THE Wish opening SHALL contain no horror, no Ghost_Text, no Key_Modal and no Hand_Scare (31.2, 42.7).
6. WHILE the box opens, THE Player SHALL keep Mute and Skip to Message visible and usable, and Skip to Message SHALL go straight to the Final_Card (9.5).
7. THE opening sounds SHALL stay within the Peak_Cap and the Short_Term_Limit (48.4).

### Requirement 54: Dread key and the lying demon

**User Story:** As a Sender of a Dread card, I want the Recipient to need a key that only a lying demon can give, so that the Recipient walks into the trap by trusting it.

#### Acceptance Criteria

1. WHEN the Recipient activates "Open the box" on a Dread Card, THE Player SHALL jolt the lid without opening it and play a lock click for `BOX.lockedMs`, and SHALL dim the room over about 2 seconds from `BOX.startLight` to a gloom level of about 0.3 (lower candles, a deeper vignette, a cold tint).
2. WHEN the locked lid ends, THE Player SHALL open the Key_Modal in the `locked` state with the text "This box needs a key.", a key input that is blurred and disabled, and one button "Summon the demon".
3. THE Key_Modal SHALL be a modal dialog with an English accessible name, SHALL trap focus while open, and SHALL return focus when it closes (22.2, 22.4).
4. WHEN the Recipient activates "Summon the demon", THE Player SHALL close the Key_Modal and show the Spirit_Board on the Candle_Table with the Spirit_Clue.
5. WHEN the Spirit_Board appears, THE Player SHALL run the Demon_Spelling: the Planchette SHALL move by itself to each letter of the Spirit_Word in reverse order (for "POD": D, O, P), about 900 ms per letter, with each letter glowing and a whisper per letter.
6. THE Spirit_Board SHALL show two small blood-ink hints: "Don't trust the demon." and "The opposite of a lie is the truth.".
7. WHILE the Demon_Spelling runs, THE Spirit_Board SHALL show its entry strip blurred and locked and SHALL accept no letter input.
8. WHEN the Demon_Spelling ends, THE Spirit_Board SHALL start the Board_Entry, in which the Recipient enters exactly N letters by tapping or clicking a letter, resting the Planchette on it, or typing it (45.9, 22.3), with no letter judged on its own.
9. WHEN the Recipient has entered N letters, THE Player SHALL treat the entry as right if it equals the Spirit_Word and as wrong otherwise, including when it equals the reversed word the demon spelled.
10. WHEN the Board_Entry is right, THE Player SHALL open the Key_Modal in the `unlocked` state with the key input enabled and focused and one button "Open the box".
11. THE Key_Modal key input SHALL accept letters only, SHALL uppercase them, SHALL hold at most N letters, and SHALL submit on Enter or on "Open the box" only when N letters are in.
12. IF the Recipient submits a key that differs from the Spirit_Word, THEN THE Player SHALL treat it as a wrong answer (54.13).
13. WHEN a wrong answer happens on the Spirit_Board or in the Key_Modal, THE Player SHALL lower the Box_Light to `BOX.missLight[2]`, stay silent for `SPIRIT.silenceBeforeScareMs`, burst the lid open, and start the Hand_Scare of kind `wrong` (46.1).
14. WHEN the Hand_Scare message shows after kind `wrong`, THE Player SHALL show "Wrong, {name}." with the Ghost_Text and offer only "Try again", with no "Read the letter" and no Skip to Message.
15. WHEN the Recipient activates "Try again", THE Player SHALL return to a fresh Spirit_Board on which the demon spells again, and SHALL run the next Hand_Scare faster.
16. WHEN the Recipient submits the Spirit_Word in the Key_Modal, THE Player SHALL swing the lid open, raise the Box_Card with the opening text for `SPIRIT.tooEasyHoldMs`, and then start the Hand_Scare of kind `tooEasy`, followed by "Did you really think it would be that easy, {name}?" and only "Read the letter" (46.3).
17. WHEN the Recipient activates "Read the letter", THE Player SHALL show the Final_Card with its one action "Prank someone else" (32.7).
18. THE Player SHALL show no Skip to Message control anywhere in the Dread flow, and SHALL keep Mute visible and usable everywhere except during the Hand_Scare (48.2).
19. THE Spirit_Board and the Key_Modal SHALL never state the number of tries.
20. THE Demon_Spelling, the gloom and the burst SHALL contain no flashing that exceeds three flashes in any one-second period (48.3), and their sounds SHALL stay within the Peak_Cap and the Short_Term_Limit (48.4).
21. WHERE Reduced_Motion is active, THE Player SHALL keep the same steps and outcomes, SHALL show the Demon_Spelling as letters lighting up in turn without Planchette travel, and SHALL replace the lid jolt and the burst with opacity-only changes (48.5).
22. WHEN the Sender runs "Preview the wrong answer", THE Player SHALL start at the Hand_Scare of kind `wrong`; WHEN the Sender runs "Preview the right answer", THE Player SHALL play the full Dread flow.
23. THE Judge_Demo SHALL run this flow in the Christmas Wood_Box with the Spirit_Word "KIRO", so the demon spells "ORIK" (45.12, 44).

#### Criteria changed by Requirements 52 to 54

| Criterion | Change |
|---|---|
| 49.1 to 49.6, 49.8, 49.9 | Replaced: the Wood_Box on the Candle_Table (52.1 to 52.12) instead of the paper Gift_Box and the street-light background; the twist-free and identical-in-both-Moods rules stay (52.3, 52.6) |
| 49.7, 8.3, 39.1 | Unchanged: nothing plays before "Open the box"; that tap turns sound on (52.8) |
| 49.10, 33 | Unchanged: title, social metadata, Link_Preview_Image and email stay twist-free and identical for both Moods |
| 50.1 to 50.8 | Replaced by 53: the lid swings open on hinges and the surprise is realistic; Skip and Mute stay in Wish (53.6) |
| 51.1 | Replaced: the lid jolts, the lock clicks and the room grows gloomy (54.1) |
| 51.2, 51.3 | Replaced: no lid camera move and no paper peel; the Key_Modal, then the Spirit_Board on the Candle_Table with the Demon_Spelling and the Board_Entry (54.2 to 54.8) |
| 51.4 to 51.8, 51.12 | Replaced: no three tries and no Miss reactions; one wrong answer, on the board or in the Key_Modal, starts the Hand_Scare (54.9, 54.12, 54.13); no tries are stated anywhere (54.19) |
| 51.9, 47.4 | Replaced: after kind `wrong` only "Try again" is offered; "Read the letter" is offered only after kind `tooEasy` (54.14, 54.16) |
| 51.10 | Replaced: "Try again" returns to a fresh Spirit_Board and the demon spells again (54.15) |
| 51.11, 47.3 | Replaced: the right Board_Entry unlocks the Key_Modal and the right key opens the box before the `tooEasy` Hand_Scare (54.10, 54.16) |
| 51.13, 9.2, 9.5, 48.2 | Changed for Dread: no Skip to Message anywhere in the Dread flow; Mute stays except during the Hand_Scare (54.18). Wish keeps Skip (53.6) |
| 51.15, 48.5 | Replaced by 54.21 for the new steps |
| 51.16 | Replaced by 54.22 |
| 45.8, 47.1, 47.2 | Replaced for the box flow by 54.1 to 54.13 |
| 9.6, 9.7 | Unchanged: if media fails to load, the Player still offers continue and read-message controls in both Moods |
| 44.3, 44.4, 18.2 | The judges' letter arrives in the Christmas Wood_Box and runs the Key_Modal and the lying demon with "KIRO" (54.23) |
| 6.1 to 6.3, 41.17, 41.18 | Unchanged: the server Timed_Duration formula and the 30-second check stay as before; the time the Recipient takes on the board and in the Key_Modal is not counted |
| 10.4, 32.6, 32.7 | Unchanged: exactly one onward action per Mood |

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
| A22 | Ritual timings | `RITUAL` in `lib/config.ts`: hint after 4 s, Wish Reward 2.5 s, Dread Fake_Out 1.5 s, 3 knocks, 90 px drag threshold | Low | Playtest on a phone; every Template stays within the Max_Timed_Duration |
| A23 | Ghost_Text source | Rule-based `ghostTwin`, derived on demand, not stored and not editable | Low | Team review of the generated lines for each occasion |
| A24 | Gift box timings and light | `BOX` in `lib/config.ts`: start light 0.55, Miss light 0.35, 0.15 and 0.03, open light 1, locked lid 1.2 s, Wish surprise 2.5 s; `SPIRIT.lives` 3 | Low | Playtest on a phone; text over the background keeps a 4.5:1 contrast ratio at every light step |
| A25 | Wooden box rendering and the demon timing | three.js Wood_Box with CC0 Poly Haven materials and a photo-based 2D fallback; Dread gloom about 0.3; the demon takes 700 ms + 900 ms per letter + 800 ms | Low | Frame rate on a mid-range phone; WebGL fallback screenshot; the reversed word is readable at 360 px |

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
| Rituals, Ghost_Text, haunted creator, judges' letter | 41 to 44 | Task 17 checks |
| Spirit board and Hand_Scare | 45 to 48 | Task 18 checks |
| Gift box and card (replaced by 52 to 54) | 49 to 51 | Task 19 checks |
| Wooden box and the lying demon | 52 to 54 | Task 20 checks |
