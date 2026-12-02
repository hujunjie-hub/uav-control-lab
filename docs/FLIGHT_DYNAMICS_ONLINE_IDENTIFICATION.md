# 飞行动力学在线参数辨识：模型、RLS 与安全更新

## 实验目的

本实验在软件在环（SIL）中生成一段有界多正弦激励数据，使用递归最小二乘（RLS）逐样本估计：

- 质量 (m)
- 对角惯量 (I_x,I_y,I_z)
- 线性阻尼 (d_v)
- 共享角阻尼 (d_\omega)
- 电机一阶时间常数 (\tau_m)

该实验不接入硬件、不采集真实飞行数据，也不替代真实系统的安全辨识流程。

## 为什么不能一次把所有参数都辨识出来

运动方程中，平动加速度包含 (k_f/m) 和 (d_v/m)：

\[
\dot v_n=g_n-\frac{k_f}{m}S_\omega R_{nb}e_3-\frac{d_v}{m}v_n
\]

仅凭运动数据，推力系数 (k_f) 与质量 (m) 存在比例耦合。必须先通过推进系统台架实验标定 (k_f)，才能把 (k_f/m) 转换为质量，再计算线性阻尼。

角动力学同样依赖已知电机力矩模型。惯量估计需要已标定的 (k_f)、(k_m) 和机臂长度。若这些标定量有偏差，估计的质量和惯量会带有系统性偏差。

## 激励与数据

实验使用集体推力、滚转、俯仰、偏航的多频正弦组合，并叠加小幅姿态/角速度稳定反馈，避免长时间开环激励导致姿态发散。默认 400 个采样间隔，采样周期沿用 NMPC 模型设置。

测量噪声作用于速度、姿态、机体系角速度和电机转速。速度和角速度的一阶导数使用 Savitzky–Golay 滤波计算，避开滤波窗口两端样本。

## 平动参数回归

令 (S_\omega=\sum_i\omega_i^2)，(R_{nb}) 为机体系到 NED 的旋转矩阵。把回归量缩放后：

\[
\theta_t=
\begin{bmatrix}
10^6 k_f/m\\
d_v/m
\end{bmatrix},
\qquad
\phi_{t,j}=
\begin{bmatrix}
10^{-6}S_\omega(R_{nb}e_3)_j\\
(v_n)_j
\end{bmatrix}
\]

\[
y_{t,j}=(g_n-\dot v_n)_j=\phi_{t,j}^T\theta_t
\]

当 (k_f) 已标定时：

\[
\hat m=\frac{10^6k_f}{\hat\theta_{t,1}},
\qquad
\hat d_v=\hat m\hat\theta_{t,2}
\]

## 转动参数回归

刚体转动方程：

\[
\tau=I\dot\omega+\omega\times(I\omega)+d_\omega\omega
\]

令 (I=\operatorname{diag}(I_x,I_y,I_z))，可写成：

\[
\begin{aligned}
\tau_x&=I_x\dot p-I_yqr+I_zqr+d_\omega p\\
\tau_y&=I_xrp+I_y\dot q-I_zrp+d_\omega q\\
\tau_z&=-I_xpq+I_ypq+I_z\dot r+d_\omega r
\end{aligned}
\]

把三个轴的观测堆叠后，使用同一个参数向量 ([I_x,I_y,I_z,d_\omega]^T) 做线性回归。电机力矩由测量转速和已标定的推进系数计算。

## 电机时间常数

在每个采样间隔内，目标转速为 (\Omega_k=u_k\Omega_{max})：

\[
\omega_{k+1}-\Omega_k
=\alpha(\omega_k-\Omega_k)
\]

\[
\hat\tau_m=-\frac{T_s}{\ln\hat\alpha}
\]

四个电机的样本合并估计同一个一阶时间常数。

## RLS 更新

对每个观测 (y_k=\phi_k^T\theta+\epsilon_k)，递归更新为：

\[
\begin{aligned}
K_k&=\frac{P_{k-1}\phi_k}{\lambda+\phi_k^TP_{k-1}\phi_k}\\
\hat\theta_k&=\hat\theta_{k-1}+K_k(y_k-\phi_k^T\hat\theta_{k-1})\\
P_k&=\lambda^{-1}(P_{k-1}-K_k\phi_k^TP_{k-1})
\end{aligned}
\]

当前教学实验固定使用遗忘因子 (\lambda=0.999)，并绘制逐样本参数收敛曲线。它用于演示在线更新过程，不代表真实飞控系统中遗忘因子的通用最优值。

## 可辨识性与应用门槛

参数结果必须同时通过：

- 回归矩阵满秩、归一化条件数合理；
- 电机激励强度足够；
- 质量、惯量、阻尼和时间常数满足物理范围；
- 平动、转动和电机模型拟合质量达到门槛。

未通过时只展示诊断结果，不允许应用参数。

应用时只更新 NMPC 控制模型，不修改被控对象。系统会冻结更新前的被控对象绝对参数，保证更新前后闭环对比使用同一个仿真对象。(k_f) 和 (k_m) 不由本实验独立估计，应先使用推进系统辨识实验校准。

## 推荐实验顺序

1. 在推进系统台架实验中辨识并独立验证 (k_f,k_m,\tau_m)。
2. 将可信的 (k_f,k_m) 载入 NMPC 模型。
3. 在 NMPC 页面设置质量、惯量、阻尼和电机参数偏差。
4. 运行飞行动力学 RLS 辨识，观察估计收敛、残差、条件数和参数不确定度。
5. 只有通过应用门槛时，才把估计参数更新到 NMPC 控制模型。
6. 使用同一个被冻结的被控对象重新运行闭环 SIL，比较一步预测误差与最终跟踪误差。

