-- Small admin-editable settings (key/value). Used for the Sessionize speaker
-- override and the list of Sessionize events dismissed from the import
-- suggestions. Additive, so the old Worker keeps running against it.
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
