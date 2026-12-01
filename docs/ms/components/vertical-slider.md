# Peluncur Menegak {#vertical-slider}

Peluncur menegak dengan gelembung penunjuk hover yang menunjukkan nilai di bawah penuding, dan label output yang boleh memformatkan nilai melalui fungsi.

## Pratonton {#preview}

<DemoWidget title="Konfigurasi peluncur menegak" src="/demo/preview.html?c=vertical-slider" height="440" />

Setiap jubin dilabel dengan atribut yang ditetapkannya. Klik, seret, atau
<kbd>Tab</kbd> ke widget dan gunakan papan kekunci — bar di bawah adegan
memaparkan peristiwa yang dikeluarkan.

### Komponen a-sxr-vertical-slider {#a-sxr-vertical-slider-component}
#### Sifat {#properties}

| Sifat | Penerangan | Nilai Lalai |
| --------            | -------------------------------------------------------   | -------------  |
| active-color        | Warna bahagian aktif (berisi) landasan | #2563EB        |
| background-color    | Warna latar belakang landasan | #F1F5F9        |
| border-color        | Warna bahagian tidak aktif landasan | #1B1B1F        |
| handle-color        | Warna pemegang | #F1F5F9        |
| handle-outer-radius | Jejari luar pemegang | 0.17           |
| handle-inner-radius | Jejari dalam pemegang | 0.13           |
| handle-outer-depth  | Kedalaman pemegang luar | 0.04           |
| handle-inner-depth  | Kedalaman pemegang dalam | 0.02           |
| hover-color         | Warna pemegang semasa hover | #0EA5E9        |
| hover-font-size     | Saiz fon label yang menunjukkan kedudukan hover pengguna | 0.2            |
| hover-height        | Tinggi label yang menunjukkan kedudukan hover pengguna | 0.35           |
| hover-percent       | Peratus semasa pada kedudukan hover pengguna |                |
| hover-width         | Lebar label yang menunjukkan kedudukan hover pengguna | 0.7            |
| keyboard-step       | Peratus ditambah/dikurangkan bagi setiap tekanan kekunci anak panah apabila difokuskan | 0.05           |
| key                 | Kekunci pintasan teks yang mengaktifkan widget (cth. 'e') |                |
| disabled            | Melumpuhkan widget: mengabaikan input, memalapkannya dan menetapkan aria-disabled | false |
| min                 | Nilai di permulaan trek (`getValue()` / `value` acara) | 0 |
| max                 | Nilai di hujung trek | 1 |
| step                | Menjajarkan nilai kepada gandaan langkah ini (0 = berterusan) | 0 |
| key-code            | Kekunci pintasan angka lama (cth. 13 untuk Enter) | -1             |
| margin              | Margin di sekeliling item | '0 0 0 0'      |
| onclick             | Fungsi Javascript untuk dilaksanakan semasa klik |                |
| onhover             | Fungsi Javascript untuk dilaksanakan semasa hover |                |
| opacity             | Ketelusan latar belakang peluncur menegak | 1.0            |
| output-font-size    | Saiz fon label yang menunjukkan nilai output | 0.2            |
| output-function     | Nama fungsi untuk mengira nilai output daripada peratus |                |
| output-text-depth   | Jarak teks output dari latar belakang label | 0.25           |
| output-width        | Lebar label yang menunjukkan nilai output | 1.0            |
| percent             | Nilai peluncur yang dipilih semasa, dari 0.0 hingga 1.0 | 0.5            |
| slider-bar-depth    |                                                           | 0.03           |
| slider-bar-width    | Lebar landasan peluncur | 0.08           |
| top-bottom-padding  | Padding yang digunakan pada tinggi landasan | 0.25           |
| height              | Tinggi item | 1              |
| width               | Lebar item | 1              |

```html
<a-sxr-vertical-slider
	width="2.5" height="0.75"
	onclick="slideActionFunction"
	percent="0.29"
	margin="0 0 0.05 0"
>
</a-sxr-vertical-slider>
```

## Julat, langkah dan seretan {#ranges-steps-and-dragging}

`percent` (0–1) ialah kedudukan sepanjang trek. Tetapkan `min`, `max` dan
`step` untuk bekerja dalam unit anda sendiri; `step` menjajarkan setiap
perubahan penuding, seretan dan papan kekunci, dan kekunci anak panah kemudian
bergerak tepat satu langkah.

```html
<a-sxr-vertical-slider id="volume" min="0" max="100" step="5" percent="0.5"
                       width="0.5" height="2.5"></a-sxr-vertical-slider>
```

```js
const volume = document.querySelector('#volume')
volume.addEventListener('input', (e) => preview(e.detail.value))   // langsung, semasa menyeret
volume.addEventListener('change', (e) => save(e.detail.value))     // disahkan

volume.components['sxr-vertical-slider'].getValue()   // 50
volume.components['sxr-vertical-slider'].setValue(75) // bergerak secara senyap (tiada peristiwa)
```

Tekan pada trek dan **seret**: nilai mengikut sinar kursor atau pengawal pada
setiap bingkai, terus menjejak melepasi hujung trek (dihadkan), dan
mengesahkan satu peristiwa `change` apabila dilepaskan. Seretan berfungsi
dengan kursor tetikus, `laser-controls` dan kursor renungan.

`aria-valuemin`, `aria-valuemax` dan `aria-valuenow` melaporkan nilai julat.

## Tandatangan panggil balik {#callback-signature}

Panggil balik `onclick` menerima **`(percent)`** — untuk pengaktifan penuding dan papan kekunci:

```js
function slideActionFunction(percent) {
  console.log('vertical slider moved to', percent)
}
```

## Label output {#output-label}

Secara lalai label memaparkan nilai semasa dalam julat `min`–`max` peluncur
(dibundarkan kepada dua perpuluhan). `output-function` boleh menggantikannya.

`output-function` menamakan **fungsi global** yang menukar peratus mentah kepada teks yang dipaparkan:

```js
function toDegrees(percent) {
  return Math.round(percent * 360) + '°'
}
```

```html
<a-sxr-vertical-slider output-function="toDegrees" percent="0.5"></a-sxr-vertical-slider>
```

Lebar, saiz fon dan kedalaman label dikawal oleh `output-width`, `output-font-size` dan `output-text-depth`.

## Penunjuk hover {#hover-indicator}

Apabila penuding berada di atas landasan, gelembung menunjukkan peratus pada kedudukan tersebut. Rupanya dikawal oleh `hover-width`, `hover-height`, `hover-font-size` dan `hover-percent`; pemegang menggunakan `hover-color`.

## Papan kekunci {#keyboard}

`↑` `↓` (dan `←` `→`) mengubah sebanyak `keyboard-step`; `Home`/`End` melompat ke 0/1.
