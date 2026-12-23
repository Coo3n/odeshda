Small rounded picture-in-picture webcam preview, shown bottom-left of the mirror while Live movement is on.

~~~jsx
<PipPreview stream={stream} onClose={stopLive} />
<PipPreview message="Camera unavailable" label="" />
~~~

- 96px wide, 3:4, mirrored. Never larger than about a fifth of the mirror width.
