# Checkbox

A labelled checkbox. Exposes `role="checkbox"` and a `checked` state, plus an
`indeterminate` (mixed) state for "select all" style parents. A disabled
checkbox ignores activation.

## Preview

<DemoWidget title="Checkbox configurations" src="/demo/preview.html?c=checkbox" height="380" />

Each tile is captioned with the attributes it sets. Click, drag, or <kbd>Tab</kbd>
to a widget and use the keyboard — the bar under the scene shows the events it
emits.

### a-sxr-checkbox Component
#### Properties

| Property         | Description                                                    | Default Value  |
| --------         | -------------------------------------------------------------  | -------------- |
| on               | Event that triggers the checkbox                               | click          |
| key              | Textual shortcut key that activates the widget (e.g. 'e')      |                |
| key-code         | Legacy numeric shortcut key (e.g. 32 for Space)                | -1             |
| onclick          | Name of a global function called on activation                 |                |
| onhover          | Name of a global function called on hover                      |                |
| checked          | Whether the box is checked                                     | false          |
| indeterminate    | Shows a dash and reports `aria-checked="mixed"`                | false          |
| disabled         | Disables the widget: ignores input, dims it and sets aria-disabled | false      |
| value            | Text of the label                                              |                |
| font-family      | Font family of the label                                       | Outfit-Regular.ttf |
| font-size        | Font size of the label                                         | 0.2            |
| font-color       | Label text color                                               | #161618        |
| border-color     | Color of the box outline                                       | #1B1B1F        |
| background-color | Color of the (invisible) hit area                              | #F1F5F9        |
| hover-color      | Box color while hovered                                        | #0EA5E9        |
| active-color     | Box color when checked or indeterminate                        | #2563EB        |
| handle-color     | Color of the empty box and of the check mark                   | #F1F5F9        |
| width            | Width of the row (box + label)                                 | 1              |
| height           | Height of the row                                              | 1              |
| margin           | Margin around the checkbox                                     | 0 0 0 0        |

```html
<a-sxr-checkbox id="terms" value="I agree to the terms"
                width="3" height="0.6"></a-sxr-checkbox>
```

## Events

Each user activation emits `change` with `{ checked, value }`:

```js
document.querySelector('#terms').addEventListener('change', (event) => {
  submit.setAttribute('disabled', !event.detail.checked)
})
```

Setting `checked` from code updates the box silently, like a native checkbox.

## Indeterminate state

`indeterminate="true"` draws a dash and sets `aria-checked="mixed"`.
Activating an indeterminate checkbox checks it and clears `indeterminate`,
matching HTML:

```html
<a-sxr-checkbox value="Select all" indeterminate="true"></a-sxr-checkbox>
```

## Keyboard

Focus the checkbox and press `Enter` or `Space` to toggle it. `key` /
`key-code` register a global shortcut — see
[Interaction](/guide/interaction#keyboard-shortcuts).
