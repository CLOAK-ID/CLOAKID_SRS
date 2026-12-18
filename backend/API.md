# CLOAKID Backend API (Member B part)

All responses: `{ success, message, data }` or `{ success: false, message, error: { code } }`.
Temporary auth: send the user id in the `x-user-id` header (to be replaced by JWT `authenticate`).

## Files (image sharing)
| Method | Path | Who | What |
|---|---|---|---|
| POST | /api/files | any user | Upload image (form-data key `file`, JPEG/PNG/WebP, max 5 MB). Stored encrypted. |
| POST | /api/files/:id/preview | file owner | Body `{ watermarkText, redactions: [{type: blur/pixelate/hide, x, y, width, height}] }`. Returns the receiver view as JPEG. Watermark is mandatory. |

## Forms (form sharing)
| Method | Path | Who | What |
|---|---|---|---|
| POST | /api/forms | any user | Body `{ title, fields: [{label, value, hidden}] }`. Real values are stored encrypted. |
| POST | /api/forms/:id/preview | form owner | Body `{ watermarkText }`. Hidden values are replaced by `[HIDDEN]`. |

## Access requests
| Method | Path | Who | What |
|---|---|---|---|
| POST | /api/shares/:id/requests | receiver of the share | Body `{ requestType: time/views/reveal, requestedValue, message }`. |
| GET | /api/requests | sender or receiver | Lists my requests. |
| PATCH | /api/requests/:id | sender of the share | Body `{ status: approved/rejected }`. Approving time or views changes the share. |

## Other
| Method | Path | Who | What |
|---|---|---|---|
| GET | /api/shares/:id/activity | sender of the share | Audit trail of the share. |
| DELETE | /api/shares/:id | sender of the share | Permanent delete. |
| GET | /api/notifications | any user | My notifications. |
| PATCH | /api/notifications/:id/read | owner | Mark as read. |
| GET | /api/admin/users | admin (checked in the database) | List users, no passwords. |
| PATCH | /api/admin/users/:id | admin | Body `{ accountStatus }`. Needs `accountStatus` in User.js. |
| GET | /api/admin/activity | admin | System activity log. |

## Functions for the share view (used by Member A)
- `getProcessedImage(fileId)` in services/fileService.js returns ONLY the redacted, watermarked image.
- `getProcessedForm(formId)` in services/formService.js returns ONLY the masked form.
- `deleteFileBytes(fileId)` and `deleteFormBytes(formId)` remove the stored data.

## Known limits
- Approving a `reveal` request only records the approval. The sender must re-run the preview with fewer redactions.
- A screenshot taken by the receiver cannot be prevented.
- Deleting a share cannot remove its file until Share.js has `fileId`.
