// Simple 4‑D Gaussian splat utility
// Generates a 4‑dimensional Gaussian kernel and visualises it on a canvas.
// Parameters:
//   sigma: standard deviation for each dimension
//   size: [x, y, z, w] number of voxels per dimension
//   center: [x, y, z, w] coordinates of the centre voxel
// Note: For demo purposes, we only draw the first three dimensions on a 2‑D canvas using the fourth dimension as intensity.

function generateGaussianKernel(sigma, size, center) {
  const kernel = new Float32Array(size[0]*size[1]*size[2]*size[3]);
  let idx = 0;
  for (let w = 0; w < size[3]; w++) {
    for (let z = 0; z < size[2]; z++) {
      for (let y = 0; y < size[1]; y++) {
        for (let x = 0; x < size[0]; x++) {
          const dx = (x - center[0]) / sigma;
          const dy = (y - center[1]) / sigma;
          const dz = (z - center[2]) / sigma;
          const dw = (w - center[3]) / sigma;
          const val = Math.exp(-(dx*dx + dy*dy + dz*dz + dw*dw)/2);
          kernel[idx++] = val;
        }
      }
    }
  }
  return kernel;
}

// Visualise using a canvas
function drawKernelOnCanvas(kernel, size) {
  const canvas = document.createElement('canvas');
  canvas.width = size[0]*2; // 2× for visibility
  canvas.height = size[1]*2;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(canvas.width, canvas.height);
  // map [x,y] -> sum over z,w
  for (let y = 0; y < size[1]; y++) {
    for (let x = 0; x < size[0]; x++) {
      let sum = 0;
      for (let z = 0; z < size[2]; z++) {
        for (let w = 0; w < size[3]; w++) {
          const idx = ((((w*size[2]+z)*size[1]+y)*size[0]) + x);
          sum += kernel[idx];
        }
      }
      const v = Math.min(255, Math.floor(sum*255));
      const i = (y*canvas.width + x) * 4;
      img.data[i] = v; img.data[i+1] = v; img.data[i+2] = v; img.data[i+3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  document.body.appendChild(canvas);
}

// Demo: on button click, generate and show
document.addEventListener('DOMContentLoaded', () => {
  const btn = document.createElement('button');
  btn.textContent = 'Show 4‑D Gaussian Splat Demo';
  btn.onclick = () => {
    const kernel = generateGaussianKernel(5, [30,30,1,1], [15,15,0,0]);
    drawKernelOnCanvas(kernel, [30,30,1,1]);
  };
  document.body.appendChild(btn);
});

export {generateGaussianKernel, drawKernelOnCanvas};
