# Primer

_Minerva_ is a simple harness based on Architecture Decision Records (ADR) and User Story Cards (USC). ADR capture important decisions about technical details. USC describe user-observable behavior. A ticket is either an ADR or a USC.

## Architecture Decision Records

ADR are markdown files. Each ADR has an identifier that starts with `adr/` and ends in a number padded to four digits. The ADR is located at `minerva/adr/<num>.md`.

An ADR consists of a question, a decision and rejected proposals. The question is the only h1 heading of the document. The decision answers the question. It consists of the paragraphs under the h2 heading "Decisions". The rejected proposals describe which other solutions were considered, and why they were rejected. They are listed under the h2 heading "Rejected". Each rejected solution lives under an h3 heading whose title summarizes the solution.

ADR should be atomic. An ADR is atomic if it is meaningful on its own, but cannot be split into multiple ADR. An ADR could be split if its

- question is compound or
- decision reaches into multiple unrelated domains.

## User Story Cards

USC are markdown files. Each USC has an identifier that starts with `usc/` and ends in a number padded to four digits. The USC is located at `minerva/usc/<num>.md`.

A USC consists of a description of behavior, context and acceptance criteria, all written in Ubiquitous Language. The description is a sentence that starts with the role and describes what the role would like to be able to do. The description is the only h1 heading of the document. The context answers _why_ the role would like to be able to do that. The context consists of the paragraphs after the h2 heading "Context". The acceptance criteria are a list of properties that must be true in order for the user story to become active. The acceptance criteria follow the h2 heading "Acceptance Criteria".

USC should be atomic. A USC is atomic if it is meaningful on its own, but cannot be split into multiple USC. A USC could be split if its

- behavior is compound,
- context has more than 1000 words, or
- acceptance criteria could be partitioned into subsets that describe distinct behaviors.

## Frontmatter

Tickets share the same frontmatter schema. The identifier is not part of the frontmatter. It is derived from the location of the file.

The frontmatter holds the required key `status`, which maps to one of `planned`, `active`, `superseded` or `retired`. The key `superseded_by` is permitted only if `status` maps to `superseded`, and then it is required. It maps to a list of at least one identifier. Each identifier names an existing ticket of the same kind, other than the ticket itself. No other keys are permitted.

Once a ticket is on `main` and its status is not `planned`, its body is immutable. To change it, copy the ticket into a new ticket with the status `planned` and change the copy. Once the copy is ready to replace the old ticket, set the old ticket to `superseded` and the new ticket to `active`. The old ticket lists the new ticket in `superseded_by`.

## Pull Requests

Pull requests are the primary mechanism to change the status or contents of tickets.

A pull request may only

- edit the content of multiple tickets,
- activate zero or one USC,
- supersede or retire zero or one USC,
- activate zero, one or multiple ADR, and
- supersede or retire zero, one or multiple ADR.

## Glossary

The glossary, located at `minerva/GLOSSARY.md`, consists of words and their definitions. Each word is an h2 heading. Its definition consists of the paragraphs directly underneath that heading.
