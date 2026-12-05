# Legacy review

## Files inspected

- `App.java`
- `db/DatabaseConnection.java`
- `Padosi.Data sql.txt`

## Existing behavior

The Java console connects to MySQL and lists/registers users, lists/posts
rentals, lists/posts requests, and creates a simple transaction for a listing.
The SQL script creates four tables and inserts sample rows.

## Risks and limitations

- `App.java` uses fixed actor IDs (`3`) for registrations/listings/requests and
  embeds a default password when registering users.
- Users can choose their initial trust score; identity and authorization are
  not session-backed.
- Reservation checks and listing updates are separate operations without a
  database transaction or lock, allowing simultaneous borrowers to race.
- The generated pickup OTP is shown in console output and is not tied to an
  authenticated handoff.
- The SQL setup script drops and recreates tables, destroying existing data.
- The sample SQL contains demo identities and password hashes and must never be
  treated as real users or migrated as production data.
- The database connection used hardcoded local credentials in the original
  history; the current branch reads the password from `DB_PASSWORD` or an
  untracked properties file.

The Java prototype is retained in Git history. Its business logic is not used
as the Padosi 2.0 implementation.
