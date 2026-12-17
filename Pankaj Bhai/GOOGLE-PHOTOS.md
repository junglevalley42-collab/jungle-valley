# Google Photos gallery
The homepage and gallery use /api/photos/album. The server lists every page of photos in one app-created album and proxies images by album member ID. An open page checks once per minute. On a service error it keeps its latest gallery, or shows the bundled resort photos on first load.

1. Enable the Google Photos Library API in Google Cloud and create an OAuth client. Authorize the album owner with offline access using the scopes https://www.googleapis.com/auth/photoslibrary.appendonly and https://www.googleapis.com/auth/photoslibrary.readonly.appcreateddata. Use the same Google Cloud project when creating albums, uploading and reading.
2. Put PHOTOS_CLIENT_ID, PHOTOS_CLIENT_SECRET and PHOTOS_REFRESH_TOKEN in a local .env file. These are server settings. Keep them out of VITE_* variables and Git.
3. Run node --env-file=.env server/manage-album.mjs create "Jungle Valley". Set PHOTOS_ALBUM_ID in .env to the returned ID and restart Vite.
4. Run node --env-file=.env server/manage-album.mjs upload "path/to/image.jpg" for each photo you want published. The album is a public website source. The site displays all app-uploaded photos in that album.
5. Vite development and preview serve the photo endpoint locally. For production run node server/photos.mjs in a persistent Node service with those environment variables. Route /api/photos/* on the website origin to this service. A static Firebase Hosting deploy alone serves the bundled gallery. If using Firebase Hosting with a Cloud Run rewrite, deploy the service and configure the rewrite for your project and region first.

Google limits Library API access to app-created content. Ordinary contributions to a shared album through Google Photos cannot be enumerated from its sharing link. See https://developers.google.com/photos/support/updates.
