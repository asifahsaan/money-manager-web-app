# Android signing key

Every APK must be signed with the same key, or the phone refuses to install it over the old one
("App not installed"). GitHub's build machines make a new throwaway key each time, so the project
keeps its own.

## Set up once

In Git Bash, in the repo folder (needs `gh auth login` done):

```bash
bash scripts/setup-signing-key.sh
```

It makes the key in `~/money-manager-signing/` and adds two repository secrets:
`ANDROID_KEYSTORE_BASE64` and `ANDROID_KEYSTORE_PASSWORD`.

Back that folder up somewhere private. Never commit it or send it to anyone.

## After that

Build the APK as usual. **Uninstall the app once** before installing the first APK signed with the
new key; later ones install as updates. The workflow shows a warning if the secret is missing.

A Play Store release would additionally need a release build and Play App Signing.
