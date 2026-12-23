Underlined text action for secondary controls that should stay out of the way, such as Edit avatar in the top bar.

~~~jsx
<TextButton onClick={openAvatar}>Edit avatar</TextButton>
<TextButton tone="quiet" icon="webcam">Use webcam</TextButton>
~~~

- tone: default (primary ink) or quiet (secondary ink, primary on hover).
- The underline is 1.5px and firms up on hover. Ink follows the surface: black on light papers, white on chrome.
