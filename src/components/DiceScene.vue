<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

const emit = defineEmits(['revealed'])
const container = ref(null)
const webglError = ref(false)

const BASE_TOP = 0.36
const CUP_CLOSED_Y = BASE_TOP + 0.015
const CUP_LIFT_DISTANCE = 3.7
const DIE_SIZE = 0.86
const DIE_Y = BASE_TOP + DIE_SIZE / 2 + 0.012

// 盅盖住时的默认相机（不改变）；仅在抬盅揭晓后平滑过渡到揭晓机位，让骰子点数面更朝向用户。
const DEFAULT_CAM_POS = new THREE.Vector3(0, 6.0, 11.6)
const DEFAULT_CAM_TARGET = new THREE.Vector3(0, 1.5, 0)
const REVEAL_CAM_POS = new THREE.Vector3(0, 7.4, 8.7)
const REVEAL_CAM_TARGET = new THREE.Vector3(0, 1.05, 0)

function blendCamera(fromPos, toPos, fromTarget, toTarget, t) {
  camera.position.lerpVectors(fromPos, toPos, t)
  camera.lookAt(
    THREE.MathUtils.lerp(fromTarget.x, toTarget.x, t),
    THREE.MathUtils.lerp(fromTarget.y, toTarget.y, t),
    THREE.MathUtils.lerp(fromTarget.z, toTarget.z, t),
  )
}

let renderer
let scene
let camera
let cup
let dice = []
let animationFrame = 0
let resizeObserver
let environmentTarget
let pmremGenerator
let rolling = false
let covered = false
let disposed = false
const activeTweens = new Set()
const pointerNdc = new THREE.Vector2()
const cupRaycaster = new THREE.Raycaster()

// 六面点数与法线一一对应，相对面的点数之和均为 7。
const FACE_DEFINITIONS = {
  1: { normal: new THREE.Vector3(0, 1, 0), u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 0, -1) },
  6: { normal: new THREE.Vector3(0, -1, 0), u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 0, 1) },
  2: { normal: new THREE.Vector3(0, 0, 1), u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 1, 0) },
  5: { normal: new THREE.Vector3(0, 0, -1), u: new THREE.Vector3(-1, 0, 0), v: new THREE.Vector3(0, 1, 0) },
  3: { normal: new THREE.Vector3(1, 0, 0), u: new THREE.Vector3(0, 0, -1), v: new THREE.Vector3(0, 1, 0) },
  4: { normal: new THREE.Vector3(-1, 0, 0), u: new THREE.Vector3(0, 0, 1), v: new THREE.Vector3(0, 1, 0) },
}

// 五颗骰子自然散落在底盘上，最小中心距大于骰子尺寸避免穿模，并保留轻微 Y 轴旋转。
const DICE_POSITIONS = [
  { x: -1.20, z: -0.50, yaw: -0.32 },
  { x: 0.05, z: -0.95, yaw: 0.24 },
  { x: 1.20, z: -0.45, yaw: -0.42 },
  { x: -0.75, z: 0.75, yaw: 0.38 },
  { x: 0.75, z: 0.75, yaw: -0.2 },
]

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3)

/** 将逐帧动画封装为 Promise，保证摇骰阶段严格按顺序执行。 */
function tween(duration, update, easing = (t) => t) {
  if (disposed) return Promise.resolve()

  return new Promise((resolve) => {
    activeTweens.add({
      start: performance.now(),
      duration,
      update,
      easing,
      resolve,
    })
  })
}

function createSoftShadow() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const context = canvas.getContext('2d')
  const gradient = context.createRadialGradient(128, 128, 12, 128, 128, 126)
  gradient.addColorStop(0, 'rgba(0, 0, 0, 0.62)')
  gradient.addColorStop(0.5, 'rgba(0, 0, 0, 0.28)')
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)')
  context.fillStyle = gradient
  context.fillRect(0, 0, 256, 256)

  const texture = new THREE.CanvasTexture(canvas)
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(7.8, 7.8),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = -0.045
  scene.add(shadow)
}

function createBase(blueMaterial) {
  const baseGroup = new THREE.Group()

  // 车削轮廓让底盘同时拥有厚度、斜角和圆润高光。
  const profile = [
    [0, 0], [2.38, 0], [2.49, 0.035], [2.55, 0.11],
    [2.54, 0.19], [2.48, 0.255], [2.36, 0.30], [0, 0.30],
  ].map(([radius, y]) => new THREE.Vector2(radius, y))

  const base = new THREE.Mesh(new THREE.LatheGeometry(profile, 96), blueMaterial)
  base.castShadow = true
  base.receiveShadow = true
  baseGroup.add(base)

  const top = new THREE.Mesh(
    new THREE.CylinderGeometry(2.36, 2.36, 0.065, 96),
    new THREE.MeshPhysicalMaterial({
      color: 0x2d6db0,
      roughness: 0.32,
      metalness: 0.28,
      clearcoat: 0.65,
      clearcoatRoughness: 0.26,
    }),
  )
  top.position.y = 0.327
  top.receiveShadow = true
  baseGroup.add(top)

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(2.43, 0.033, 12, 96),
    new THREE.MeshStandardMaterial({ color: 0x5aa0d6, roughness: 0.26, metalness: 0.6 }),
  )
  rim.rotation.x = Math.PI / 2
  rim.position.y = 0.255
  baseGroup.add(rim)

  scene.add(baseGroup)
}

function createCurvedBadge() {
  // 将圆形网格投射到圆柱面上，避免普通平面铭牌边缘嵌入杯体。
  const geometry = new THREE.CircleGeometry(1, 72)
  const positions = geometry.attributes.position

  for (let index = 0; index < positions.count; index += 1) {
    const originalX = positions.getX(index)
    const originalY = positions.getY(index)
    const x = originalX * 1.04
    const localY = originalY * 1.36
    const y = localY + 2.0
    const bodyRadius = 1.935 - ((localY + 1.36) / 2.72) * 0.055
    const z = Math.sqrt(Math.max(0.01, bodyRadius * bodyRadius - x * x)) + 0.024
    positions.setXYZ(index, x, y, z)
  }

  geometry.computeVertexNormals()
  const badge = new THREE.Mesh(
    geometry,
    new THREE.MeshPhysicalMaterial({
      color: 0xc2a068,
      metalness: 0.72,
      roughness: 0.33,
      clearcoat: 0.2,
      side: THREE.DoubleSide,
    }),
  )
  badge.castShadow = true
  return badge
}

function createCup(blueMaterial) {
  const group = new THREE.Group()
  group.position.y = CUP_CLOSED_Y

  // 盅体为带壁厚的开口壳体，封闭顶盖会遮住内部翻滚的骰子。
  const wallProfile = [
    [1.91, 0], [2.00, 0.05], [2.04, 0.15], [2.04, 0.25],
    [1.98, 0.48], [1.90, 1.05], [1.85, 1.8], [1.82, 2.65],
    [1.84, 3.25], [1.91, 3.75], [1.94, 3.97], [1.91, 4.08],
    [1.83, 4.15], [1.72, 4.15], [1.69, 4.07], [1.72, 3.95],
    [1.75, 3.75], [1.68, 3.25], [1.66, 2.65], [1.69, 1.8],
    [1.74, 1.05], [1.82, 0.45], [1.86, 0.18], [1.86, 0.08], [1.91, 0],
  ].map(([radius, y]) => new THREE.Vector2(radius, y))

  const wall = new THREE.Mesh(new THREE.LatheGeometry(wallProfile, 96), blueMaterial)
  wall.castShadow = true
  wall.receiveShadow = true
  group.add(wall)

  const capMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x114a82,
    roughness: 0.3,
    metalness: 0.38,
    clearcoat: 0.7,
    clearcoatRoughness: 0.25,
  })
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(1.72, 1.72, 0.10, 96),
    [blueMaterial, capMaterial, capMaterial],
  )
  cap.position.y = 4.12
  cap.castShadow = true
  group.add(cap)

  // 盅顶内凹的深色区域，还原参考图盅底的凹陷质感。
  const capInner = new THREE.Mesh(
    new THREE.CylinderGeometry(1.46, 1.46, 0.05, 96),
    new THREE.MeshPhysicalMaterial({
      color: 0x0a3158,
      roughness: 0.55,
      metalness: 0.2,
      clearcoat: 0.15,
    }),
  )
  capInner.position.y = 4.112
  group.add(capInner)

  const trimMaterial = new THREE.MeshStandardMaterial({
    color: 0x5aa0d6,
    roughness: 0.25,
    metalness: 0.6,
  })
  const topRim = new THREE.Mesh(new THREE.TorusGeometry(1.82, 0.052, 14, 96), trimMaterial)
  topRim.rotation.x = Math.PI / 2
  topRim.position.y = 4.145
  group.add(topRim)

  const bottomRim = new THREE.Mesh(new THREE.TorusGeometry(1.995, 0.045, 12, 96), trimMaterial)
  bottomRim.rotation.x = Math.PI / 2
  bottomRim.position.y = 0.16
  group.add(bottomRim)

  group.add(createCurvedBadge())
  scene.add(group)
  return group
}

function getPipPositions(value) {
  const d = 0.23
  const corners = [[-d, -d], [d, d]]
  const four = [[-d, -d], [-d, d], [d, -d], [d, d]]
  const layouts = {
    1: [[0, 0]],
    2: corners,
    3: [...corners, [0, 0]],
    4: four,
    5: [...four, [0, 0]],
    6: [[-d, -d], [-d, 0], [-d, d], [d, -d], [d, 0], [d, d]],
  }
  return layouts[value]
}

function createDie(shared) {
  const group = new THREE.Group()
  const body = new THREE.Mesh(shared.bodyGeometry, shared.bodyMaterial)
  body.castShadow = true
  body.receiveShadow = true
  group.add(body)

  Object.entries(FACE_DEFINITIONS).forEach(([faceKey, face]) => {
    const value = Number(faceKey)
    const pipMaterial = value === 1 || value === 4 ? shared.redPipMaterial : shared.bluePipMaterial

    getPipPositions(value).forEach(([uOffset, vOffset]) => {
      const pip = new THREE.Mesh(shared.pipGeometry, pipMaterial)
      const position = face.normal.clone().multiplyScalar(DIE_SIZE / 2 + 0.004)
      position.addScaledVector(face.u, uOffset)
      position.addScaledVector(face.v, vOffset)
      pip.position.copy(position)
      pip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), face.normal)
      if (value === 1) pip.scale.setScalar(1.3)
      group.add(pip)
    })
  })

  scene.add(group)
  return { group, targetQuaternion: new THREE.Quaternion() }
}

function quaternionForValue(value, yaw) {
  const align = new THREE.Quaternion().setFromUnitVectors(
    FACE_DEFINITIONS[value].normal,
    new THREE.Vector3(0, 1, 0),
  )
  const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
  return turn.multiply(align)
}

function setDiceTargets(values) {
  dice.forEach((die, index) => {
    die.targetQuaternion.copy(quaternionForValue(values[index], DICE_POSITIONS[index].yaw))
  })
}

function createDice() {
  const shared = {
    bodyGeometry: new RoundedBoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 6, 0.14),
    bodyMaterial: new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.3,
      metalness: 0.02,
      clearcoat: 0.62,
      clearcoatRoughness: 0.28,
    }),
    pipGeometry: new THREE.CircleGeometry(0.09, 30),
    // 使用不受光照影响的 Basic 材质，保证点数颜色恒定鲜艳，不会因光照角度变弱。
    bluePipMaterial: new THREE.MeshBasicMaterial({ color: 0x1234ff }),
    redPipMaterial: new THREE.MeshBasicMaterial({ color: 0xff1a1a }),
  }

  dice = DICE_POSITIONS.map((position, index) => {
    const die = createDie(shared)
    die.group.position.set(position.x, DIE_Y, position.z)
    die.group.quaternion.copy(quaternionForValue(index + 1, position.yaw))
    return die
  })
}

function resetCupTransform() {
  cup.position.set(0, CUP_CLOSED_Y, 0)
  cup.rotation.set(0, 0, 0)
}

async function rollDice(values) {
  if (rolling || disposed || !cup) return false
  rolling = true
  covered = false

  try {
    // 已展示结果时先落盅，再进行下一次摇晃。
    if (cup.position.y > CUP_CLOSED_Y + 0.1) {
      const startY = cup.position.y
      const startX = cup.position.x
      const startZ = cup.position.z
      await tween(430, (progress) => {
        cup.position.y = THREE.MathUtils.lerp(startY, CUP_CLOSED_Y, progress)
        cup.position.x = THREE.MathUtils.lerp(startX, 0, progress)
        cup.position.z = THREE.MathUtils.lerp(startZ, 0, progress)
        cup.rotation.z = THREE.MathUtils.lerp(cup.rotation.z, 0, progress)
        cup.rotation.x = THREE.MathUtils.lerp(cup.rotation.x, 0, progress)
        // 重新摇骰时相机同步复位到默认机位，保证盅盖住时视角不变。
        blendCamera(REVEAL_CAM_POS, DEFAULT_CAM_POS, REVEAL_CAM_TARGET, DEFAULT_CAM_TARGET, progress)
      }, easeInOutCubic)
    }

    resetCupTransform()
    setDiceTargets(values)

    const shakeStates = dice.map((die) => ({
      position: die.group.position.clone(),
      rotation: new THREE.Euler().setFromQuaternion(die.group.quaternion),
      speedX: 11 + Math.random() * 8,
      speedY: 13 + Math.random() * 8,
      speedZ: 10 + Math.random() * 7,
      phase: Math.random() * Math.PI * 2,
    }))

    // 盅体与骰子同时运动，骰子始终限制在盅体内部空间。
    await tween(1550, (progress) => {
      const wave = progress * Math.PI * 12
      const envelope = Math.sin(Math.PI * Math.min(progress * 1.08, 1))
      cup.position.x = Math.sin(wave) * 0.105 * envelope
      cup.position.y = CUP_CLOSED_Y + Math.abs(Math.sin(wave)) * 0.075 * envelope
      cup.rotation.z = Math.sin(wave) * 0.055 * envelope
      cup.rotation.x = Math.cos(wave * 0.75) * 0.022 * envelope

      dice.forEach((die, index) => {
        const state = shakeStates[index]
        const base = DICE_POSITIONS[index]
        const phase = state.phase + progress * Math.PI * 10
        die.group.position.x = base.x + Math.sin(phase) * 0.13 * envelope
        die.group.position.z = base.z + Math.cos(phase * 0.9) * 0.12 * envelope
        die.group.position.y = DIE_Y + Math.abs(Math.sin(phase)) * 0.32 * envelope
        die.group.rotation.set(
          state.rotation.x + progress * state.speedX,
          state.rotation.y + progress * state.speedY,
          state.rotation.z + progress * state.speedZ,
        )
      })
    })

    resetCupTransform()
    const settleStates = dice.map((die) => ({
      position: die.group.position.clone(),
      quaternion: die.group.quaternion.clone(),
    }))

    // 抬盅前先停稳并对齐目标四元数，确保最终朝上的面等于随机结果。
    await tween(420, (progress) => {
      dice.forEach((die, index) => {
        const base = DICE_POSITIONS[index]
        die.group.position.set(
          THREE.MathUtils.lerp(settleStates[index].position.x, base.x, progress),
          THREE.MathUtils.lerp(settleStates[index].position.y, DIE_Y, progress),
          THREE.MathUtils.lerp(settleStates[index].position.z, base.z, progress),
        )
        die.group.quaternion.slerpQuaternions(
          settleStates[index].quaternion,
          die.targetQuaternion,
          progress,
        )
      })
    }, easeOutCubic)

    // 消除浮点误差，固定停稳姿态；此时盅仍盖着，结果尚未展示。
    dice.forEach((die, index) => {
      const base = DICE_POSITIONS[index]
      die.group.position.set(base.x, DIE_Y, base.z)
      die.group.quaternion.copy(die.targetQuaternion)
    })
    // 摇完不自动抬盅：盅保持盖住骰子，等待用户点击盅体后再揭晓。
    covered = true
    return true
  } finally {
    rolling = false
  }
}

/** 用户点击盅体时执行抬盅动画，完成后通知父组件展示结果。 */
async function revealCup() {
  if (!covered || rolling || disposed || !cup) return false
  covered = false
  rolling = true
  try {
    await tween(920, (progress) => {
      cup.position.y = CUP_CLOSED_Y + CUP_LIFT_DISTANCE * progress
      cup.position.x = -0.22 * progress
      cup.position.z = -0.16 * progress
      cup.rotation.z = -0.035 * Math.sin(progress * Math.PI * 0.8)
      // 抬盅时向后倾斜，露出盅底蓝色椭圆，与参考图抬盅视角一致。
      cup.rotation.x = -0.46 * progress
      // 揭晓阶段相机平滑过渡到略俯视、拉近的机位，让骰子点数面更朝向用户，但不夸张。
      blendCamera(DEFAULT_CAM_POS, REVEAL_CAM_POS, DEFAULT_CAM_TARGET, REVEAL_CAM_TARGET, progress)
    }, easeInOutCubic)
    emit('revealed')
    return true
  } finally {
    rolling = false
  }
}

/** 在 canvas 上点击盅体时触发揭晓，仅在结果已摇出且未揭晓时响应。 */
function onCanvasPointerDown(event) {
  if (!covered || rolling || disposed || !renderer || !camera) return
  const rect = renderer.domElement.getBoundingClientRect()
  pointerNdc.set(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1,
  )
  cupRaycaster.setFromCamera(pointerNdc, camera)
  if (cupRaycaster.intersectObject(cup, true).length) {
    revealCup()
  }
}

function resize() {
  if (!container.value || !renderer || !camera) return
  const { width, height } = container.value.getBoundingClientRect()
  if (!width || !height) return

  renderer.setSize(width, height, false)
  camera.aspect = width / height
  camera.fov = camera.aspect < 0.68 ? 39 : 36
  camera.updateProjectionMatrix()
}

function animate(now) {
  if (disposed) return
  animationFrame = requestAnimationFrame(animate)

  activeTweens.forEach((task) => {
    const rawProgress = Math.min((now - task.start) / task.duration, 1)
    task.update(task.easing(rawProgress))
    if (rawProgress >= 1) {
      activeTweens.delete(task)
      task.resolve()
    }
  })

  renderer.render(scene, camera)
}

function initScene() {
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60)
  camera.position.set(0, 6.0, 11.6)
  camera.lookAt(0, 1.5, 0)

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.setClearColor(0x000000, 0)
  container.value.appendChild(renderer.domElement)
  renderer.domElement.style.touchAction = 'manipulation'
  renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown)

  pmremGenerator = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  environmentTarget = pmremGenerator.fromScene(room, 0.04)
  scene.environment = environmentTarget.texture
  scene.environmentIntensity = 0.75
  room.dispose()

  scene.add(new THREE.HemisphereLight(0xb9d9ff, 0x07101e, 1.3))

  const keyLight = new THREE.DirectionalLight(0xfff4df, 2.4)
  keyLight.position.set(-4.5, 8, 6)
  keyLight.castShadow = true
  keyLight.shadow.mapSize.set(2048, 2048)
  keyLight.shadow.camera.left = -6
  keyLight.shadow.camera.right = 6
  keyLight.shadow.camera.top = 8
  keyLight.shadow.camera.bottom = -4
  keyLight.shadow.camera.near = 0.5
  keyLight.shadow.camera.far = 25
  keyLight.shadow.bias = -0.0004
  keyLight.shadow.normalBias = 0.025
  scene.add(keyLight)

  const rimLight = new THREE.DirectionalLight(0x3d8dff, 1.6)
  rimLight.position.set(5, 5, -4)
  scene.add(rimLight)

  const frontLight = new THREE.PointLight(0x78b9ff, 10, 16, 2)
  frontLight.position.set(-3, 2.5, 5)
  scene.add(frontLight)

  const blueMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x1a5fa8,
    roughness: 0.24,
    metalness: 0.3,
    clearcoat: 0.92,
    clearcoatRoughness: 0.18,
    side: THREE.DoubleSide,
  })

  createSoftShadow()
  createBase(blueMaterial)
  cup = createCup(blueMaterial)
  createDice()

  resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(container.value)
  resize()
  animationFrame = requestAnimationFrame(animate)
}

function disposeScene() {
  disposed = true
  cancelAnimationFrame(animationFrame)
  resizeObserver?.disconnect()
  activeTweens.forEach((task) => task.resolve())
  activeTweens.clear()

  if (scene) {
    const geometries = new Set()
    const materials = new Set()
    const textures = new Set()
    scene.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry)
      if (object.material) {
        const list = Array.isArray(object.material) ? object.material : [object.material]
        list.forEach((material) => {
          materials.add(material)
          Object.values(material).forEach((value) => {
            if (value?.isTexture) textures.add(value)
          })
        })
      }
    })
    textures.forEach((texture) => texture.dispose())
    materials.forEach((material) => material.dispose())
    geometries.forEach((geometry) => geometry.dispose())
  }

  environmentTarget?.dispose()
  pmremGenerator?.dispose()
  renderer?.domElement?.removeEventListener('pointerdown', onCanvasPointerDown)
  renderer?.dispose()
  renderer?.forceContextLoss()
  renderer?.domElement.remove()
}

onMounted(() => {
  try {
    initScene()
  } catch (error) {
    console.error('3D 场景初始化失败：', error)
    webglError.value = true
  }
})

onUnmounted(disposeScene)

defineExpose({ rollDice, revealCup })
</script>

<template>
  <div ref="container" class="dice-scene" aria-label="蓝色骰盅与五颗骰子的 3D 游戏场景">
    <div v-if="webglError" class="webgl-error">当前浏览器无法开启 3D 场景，请启用硬件加速后重试。</div>
  </div>
</template>
