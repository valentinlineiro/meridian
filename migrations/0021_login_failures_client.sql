-- Failed logins are counted per client, so a stranger cannot lock the owner out. Additive: old rows get ''.
ALTER TABLE login_failures ADD COLUMN client TEXT NOT NULL DEFAULT '';
