# Peluncur {#slider}

Peluncur mendatar. Nilainya ialah peratus dari `0.0` hingga `1.0`; ia bertindak balas terhadap klik pada titik tepat, kekunci anak panah dan Home/End.

<DemoWidget title="Peluncur, input dan penunjuk kemajuan" src="/demo/values.html" height="420" />

## Pratonton {#preview}

<DemoWidget title="Konfigurasi peluncur" src="/demo/preview.html?c=slider" height="400" />

Setiap jubin dilabel dengan atribut yang ditetapkannya. Klik, seret, atau
<kbd>Tab</kbd> ke widget dan gunakan papan kekunci — bar di bawah adegan
memaparkan peristiwa yang dikeluarkan.

### Komponen a-sxr-slider {#a-sxr-slider-component}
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
| height              | Tinggi item | 1              |
| hover-color         | Warna pemegang semasa hover | #0EA5E9        |
| keyboard-step       | Peratus ditambah/dikurangkan bagi setiap tekanan kekunci anak panah apabila difokuskan | 0.05           |
| key                 | Kekunci pintasan teks yang mengaktifkan widget (cth. 'e') |                |
| disabled            | Melumpuhkan widget: mengabaikan input, memalapkannya dan menetapkan aria-disabled | false |
| min                 | Nilai di permulaan trek (`getValue()` / `value` acara) | 0 |
| max                 | Nilai di hujung trek | 1 |
| step                | Menjajarkan nilai kepada gandaan langkah ini (0 = berterusan) | 0 |
| key-code            | Kekunci pintasan angka lama (cth. 13 untuk Enter) | -1             |
| left-right-padding  | Padding yang digunakan pada lebar landasan | 0.25           |
| margin              | Margin di sekeliling item | 0 0 0 0        |
| onclick             | Fungsi Javascript untuk dilaksanakan semasa klik |               |
| onhover             | Fungsi Javascript untuk dilaksanakan semasa hover |               |
| percent             | Nilai peluncur semasa, dari 0.0 hingga 1.0 | 0.5            |
| slider-bar-depth    | Kedalaman landasan peluncur | 0.03           |
| slider-bar-height   | Tinggi landasan peluncur | 0.05           |
| top-bottom-padding  | Padding yang digunakan pada tinggi landasan | 0.125          |
| width               | Lebar item | 1              |

```html
<a-sxr-slider
	width="2.5" height="0.75"
	onclick="slideActionFunction"
	percent="0.29"
	margin="0 0 0.05 0"
>
</a-sxr-slider>
```

## Julat, langkah dan seretan {#ranges-steps-and-dragging}

`percent` (0–1) ialah kedudukan sepanjang trek. Tetapkan `min`, `max` dan
`step` untuk bekerja dalam unit anda sendiri; `step` menjajarkan setiap
perubahan penuding, seretan dan papan kekunci, dan kekunci anak panah kemudian
bergerak tepat satu langkah.

```html
<a-sxr-slider id="volume" min="0" max="100" step="5" percent="0.5"
              width="2.5" height="0.5"></a-sxr-slider>
```

```js
const volume = document.querySelector('#volume')
volume.addEventListener('input', (e) => preview(e.detail.value))   // langsung, semasa menyeret
volume.addEventListener('change', (e) => save(e.detail.value))     // disahkan

volume.components['sxr-slider'].getValue()   // 50
volume.components['sxr-slider'].setValue(75) // bergerak secara senyap (tiada peristiwa)
```

Tekan pada trek dan **seret**: nilai mengikut sinar kursor atau pengawal pada
setiap bingkai, terus menjejak melepasi hujung trek (dihadkan), dan
mengesahkan satu peristiwa `change` apabila dilepaskan. Seretan berfungsi
dengan kursor tetikus, `laser-controls` dan kursor renungan.

`aria-valuemin`, `aria-valuemax` dan `aria-valuenow` melaporkan nilai julat.

## Tandatangan panggil balik {#callback-signature}

Panggil balik `onclick` menerima **`(event, percent)`**:

```js
function slideActionFunction(event, percent) {
  console.log('slider moved to', percent)
}
```

## Papan kekunci {#keyboard}

| Kekunci | Tindakan |
| --- | --- |
| `←` `→` | Ubah sebanyak `keyboard-step` (0.05 secara lalai) |
| `↑` `↓` | Ubah sebanyak `keyboard-step` |
| `Home` | Lompat ke `0` |
| `End` | Lompat ke `1` |

`aria-valuenow` mengikut `percent`.

## Pengawal VR {#vr-controllers}

Peristiwa `click` pengawal membawa persilangan sinar, jadi laser VR menetapkan peluncur pada titik tepat yang terkena sinar. Lihat [Pengawal VR](/ms/guide/interaction#vr-controllers).
