# Kotak Semak {#checkbox}

Kotak semak berlabel. Mendedahkan `role="checkbox"` dan keadaan `checked`,
serta keadaan `indeterminate` (bercampur) untuk induk gaya "pilih semua".
Kotak semak yang dilumpuhkan mengabaikan pengaktifan.

## Pratonton {#preview}

<DemoWidget title="Konfigurasi kotak semak" src="/demo/preview.html?c=checkbox" height="380" />

Setiap jubin dilabel dengan atribut yang ditetapkannya. Klik, seret, atau
<kbd>Tab</kbd> ke widget dan gunakan papan kekunci — bar di bawah adegan
memaparkan peristiwa yang dikeluarkan.

### Komponen a-sxr-checkbox {#a-sxr-checkbox-component}
#### Sifat {#properties}

| Sifat            | Penerangan                                                     | Nilai Lalai    |
| --------         | -------------------------------------------------------------  | -------------- |
| on               | Peristiwa yang mencetuskan kotak semak                         | click          |
| key              | Kekunci pintasan teks yang mengaktifkan widget (cth. 'e')      |                |
| key-code         | Kekunci pintasan angka lama (cth. 32 untuk Space)              | -1             |
| onclick          | Nama fungsi global yang dipanggil semasa pengaktifan           |                |
| onhover          | Nama fungsi global yang dipanggil semasa hover                 |                |
| checked          | Sama ada kotak ditanda                                         | false          |
| indeterminate    | Memaparkan sengkang dan melaporkan `aria-checked="mixed"`      | false          |
| disabled         | Melumpuhkan widget: mengabaikan input, memalapkannya dan menetapkan aria-disabled | false |
| value            | Teks label                                                     |                |
| font-family      | Keluarga fon label                                             | Outfit-Regular.ttf |
| font-size        | Saiz fon label                                                 | 0.2            |
| font-color       | Warna teks label                                               | #161618        |
| border-color     | Warna garis luar kotak                                         | #1B1B1F        |
| background-color | Warna kawasan sentuhan (tidak kelihatan)                       | #F1F5F9        |
| hover-color      | Warna kotak semasa hover                                       | #0EA5E9        |
| active-color     | Warna kotak apabila ditanda atau bercampur                     | #2563EB        |
| handle-color     | Warna kotak kosong dan tanda semak                             | #F1F5F9        |
| width            | Lebar baris (kotak + label)                                    | 1              |
| height           | Tinggi baris                                                   | 1              |
| margin           | Margin di sekeliling kotak semak                               | 0 0 0 0        |

```html
<a-sxr-checkbox id="terms" value="Saya bersetuju dengan terma"
                width="3" height="0.6"></a-sxr-checkbox>
```

## Peristiwa {#events}

Setiap pengaktifan oleh pengguna mengeluarkan `change` dengan `{ checked, value }`:

```js
document.querySelector('#terms').addEventListener('change', (event) => {
  submit.setAttribute('disabled', !event.detail.checked)
})
```

Menetapkan `checked` melalui kod mengemas kini kotak secara senyap, seperti kotak semak asli.

## Keadaan bercampur {#indeterminate-state}

`indeterminate="true"` melukis sengkang dan menetapkan `aria-checked="mixed"`.
Mengaktifkan kotak semak bercampur akan menandanya dan mengosongkan
`indeterminate`, sama seperti HTML:

```html
<a-sxr-checkbox value="Pilih semua" indeterminate="true"></a-sxr-checkbox>
```

## Papan kekunci {#keyboard}

Fokus kotak semak dan tekan `Enter` atau `Space` untuk menukarnya. `key` /
`key-code` mendaftarkan pintasan global — lihat
[Interaksi](/ms/guide/interaction#keyboard-shortcuts).
