Underlined text field with a small label above, used in the account sheet.

~~~jsx
<Input label="Email" type="email" placeholder="you@example.com" />
<Input label="Password" type="password" error="At least 8 characters" />
~~~

- No box, no fill: one 1.5px line that turns solid ink on focus and red on error.
- hint and error render under the field; error wins.
